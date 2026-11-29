use anchor_lang::prelude::*;
use anchor_lang::system_program::{self, Transfer};

declare_id!("GHNw3P57QsmuE3q3CocdDs51XcPXCHWdmdXkzibyrpmC");

const CATEGORY_COUNT: usize = 4;
const MAX_POD_MEMBERS: usize = 32;
const MAX_CAMPUS_NAME_BYTES: usize = 40;
const BASIS_POINTS: u16 = 10_000;

#[program]
pub mod kipawaguard {
    use super::*;

    pub fn initialize_vault(
        ctx: Context<InitializeVault>,
        category_budgets: [u64; CATEGORY_COUNT],
    ) -> Result<()> {
        let vault = &mut ctx.accounts.vault;
        vault.guardian = ctx.accounts.guardian.key();
        vault.student = ctx.accounts.student.key();
        vault.category_budgets = category_budgets;
        vault.category_spent = [0; CATEGORY_COUNT];
        vault.pending_request = false;
        vault.request_category = 0;
        vault.request_amount_ksh = 0;
        vault.gig_personal_total = 0;
        vault.gig_pod_total = 0;
        vault.gig_available_total = 0;
        vault.streak_days = 0;
        vault.last_checkin_day = -1;
        vault.bump = ctx.bumps.vault;
        Ok(())
    }

    pub fn fund_vault(ctx: Context<FundVault>, amount: u64) -> Result<()> {
        require!(amount > 0, TreasuryError::InvalidAmount);
        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.guardian.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                },
            ),
            amount,
        )
    }

    pub fn record_spend(ctx: Context<RecordSpend>, category: u8, amount: u64) -> Result<()> {
        require!(amount > 0, TreasuryError::InvalidAmount);
        let index = category_index(category)?;
        let vault = &mut ctx.accounts.vault;
        let next_spent = checked_category_spend(
            vault.category_budgets[index],
            vault.category_spent[index],
            amount,
        )?;

        let vault_info = vault.to_account_info();
        let recipient_info = ctx.accounts.recipient.to_account_info();
        require!(
            recipient_info.owner == &system_program::ID && recipient_info.data_is_empty(),
            TreasuryError::InvalidRecipient
        );
        require!(
            recipient_info.key() != vault_info.key(),
            TreasuryError::InvalidRecipient
        );
        let remaining = vault_info
            .lamports()
            .checked_sub(amount)
            .ok_or(TreasuryError::InsufficientVaultFunds)?;
        let rent_reserve = Rent::get()?.minimum_balance(vault_info.data_len());
        require!(
            remaining >= rent_reserve,
            TreasuryError::InsufficientVaultFunds
        );

        let recipient_balance = recipient_info
            .lamports()
            .checked_add(amount)
            .ok_or(TreasuryError::ArithmeticOverflow)?;
        **vault_info.try_borrow_mut_lamports()? = remaining;
        **recipient_info.try_borrow_mut_lamports()? = recipient_balance;
        vault.category_spent[index] = next_spent;
        Ok(())
    }

    pub fn request_reallocation(
        ctx: Context<StudentVault>,
        category: u8,
        amount_ksh: u64,
    ) -> Result<()> {
        require!(amount_ksh > 0, TreasuryError::InvalidAmount);
        let index = category_index(category)?;
        let vault = &mut ctx.accounts.vault;
        require!(!vault.pending_request, TreasuryError::RequestAlreadyPending);
        vault.pending_request = true;
        vault.request_category = index as u8;
        vault.request_amount_ksh = amount_ksh;
        Ok(())
    }

    pub fn approve_reallocation(
        ctx: Context<GuardianVault>,
        category: u8,
        new_category_cap_lamports: u64,
    ) -> Result<()> {
        let index = category_index(category)?;
        let vault = &mut ctx.accounts.vault;
        require!(vault.pending_request, TreasuryError::NoPendingRequest);
        require!(
            vault.request_category as usize == index,
            TreasuryError::RequestCategoryMismatch
        );
        validate_category_cap(new_category_cap_lamports, vault.category_spent[index])?;
        vault.category_budgets[index] = new_category_cap_lamports;
        vault.pending_request = false;
        vault.request_amount_ksh = 0;
        Ok(())
    }

    pub fn record_gig_income(
        ctx: Context<StudentVault>,
        gross_amount: u64,
        personal_bps: u16,
        pod_bps: u16,
    ) -> Result<()> {
        require!(gross_amount > 0, TreasuryError::InvalidAmount);
        let (personal, pod, available) = gig_split(gross_amount, personal_bps, pod_bps)?;
        let vault = &mut ctx.accounts.vault;
        vault.gig_personal_total = vault
            .gig_personal_total
            .checked_add(personal)
            .ok_or(TreasuryError::ArithmeticOverflow)?;
        vault.gig_pod_total = vault
            .gig_pod_total
            .checked_add(pod)
            .ok_or(TreasuryError::ArithmeticOverflow)?;
        vault.gig_available_total = vault
            .gig_available_total
            .checked_add(available)
            .ok_or(TreasuryError::ArithmeticOverflow)?;
        Ok(())
    }

    pub fn record_daily_checkin(ctx: Context<StudentVault>) -> Result<()> {
        let today = Clock::get()?.unix_timestamp.div_euclid(86_400);
        let vault = &mut ctx.accounts.vault;
        require!(
            vault.last_checkin_day != today,
            TreasuryError::AlreadyCheckedIn
        );
        vault.streak_days = if vault.last_checkin_day == today - 1 {
            vault.streak_days.saturating_add(1)
        } else {
            1
        };
        vault.last_checkin_day = today;
        Ok(())
    }

    pub fn create_pod(ctx: Context<CreatePod>, campus_name: String) -> Result<()> {
        require!(
            !campus_name.trim().is_empty() && campus_name.as_bytes().len() <= MAX_CAMPUS_NAME_BYTES,
            TreasuryError::InvalidCampusName
        );
        let pod = &mut ctx.accounts.pod;
        pod.organizer = ctx.accounts.organizer.key();
        pod.campus_name = campus_name;
        pod.total_contributions = 0;
        pod.votes = [0; 2];
        pod.allocated_amounts = [0; 2];
        pod.proposal_amount = 0;
        pod.proposal_recipient = Pubkey::default();
        pod.proposal_choice = 0;
        pod.proposal_nonce = 0;
        pod.proposal_executed = true;
        pod.members = Vec::new();
        pod.bump = ctx.bumps.pod;
        Ok(())
    }

    pub fn contribute_to_pod(ctx: Context<ContributeToPod>, amount: u64) -> Result<()> {
        require!(amount > 0, TreasuryError::InvalidAmount);
        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.member.to_account_info(),
                    to: ctx.accounts.pod.to_account_info(),
                },
            ),
            amount,
        )?;

        let pod = &mut ctx.accounts.pod;
        pod.total_contributions = pod
            .total_contributions
            .checked_add(amount)
            .ok_or(TreasuryError::ArithmeticOverflow)?;
        if let Some(existing) = pod
            .members
            .iter_mut()
            .find(|member| member.wallet == ctx.accounts.member.key())
        {
            existing.contributed = existing
                .contributed
                .checked_add(amount)
                .ok_or(TreasuryError::ArithmeticOverflow)?;
        } else {
            require!(
                pod.members.len() < MAX_POD_MEMBERS,
                TreasuryError::PodMemberLimitReached
            );
            pod.members.push(PodMember {
                wallet: ctx.accounts.member.key(),
                contributed: amount,
            });
        }
        Ok(())
    }

    pub fn propose_pod_allocation(
        ctx: Context<ProposePodAllocation>,
        amount: u64,
        choice: u8,
    ) -> Result<()> {
        require!(amount > 0, TreasuryError::InvalidAmount);
        require!(choice < 2, TreasuryError::InvalidVoteChoice);
        let recipient = &ctx.accounts.recipient;
        require!(
            recipient.owner == &system_program::ID
                && recipient.data_is_empty()
                && recipient.key() != ctx.accounts.pod.key(),
            TreasuryError::InvalidRecipient
        );
        let pod = &mut ctx.accounts.pod;
        pod.proposal_nonce = pod
            .proposal_nonce
            .checked_add(1)
            .ok_or(TreasuryError::ArithmeticOverflow)?;
        pod.proposal_amount = amount;
        pod.proposal_recipient = recipient.key();
        pod.proposal_choice = choice;
        pod.proposal_executed = false;
        pod.votes = [0; 2];
        Ok(())
    }

    pub fn vote_on_allocation(
        ctx: Context<VoteOnAllocation>,
        proposal_nonce: u64,
        choice: u8,
    ) -> Result<()> {
        require!(choice < 2, TreasuryError::InvalidVoteChoice);
        require!(
            proposal_nonce == ctx.accounts.pod.proposal_nonce,
            TreasuryError::StaleAllocationProposal
        );
        require!(
            !ctx.accounts.pod.proposal_executed,
            TreasuryError::NoActiveAllocation
        );
        require!(
            ctx.accounts
                .pod
                .members
                .iter()
                .any(|member| member.wallet == ctx.accounts.voter.key()),
            TreasuryError::UnauthorizedPodMember
        );
        let vote = &mut ctx.accounts.vote;
        vote.voter = ctx.accounts.voter.key();
        vote.proposal_nonce = proposal_nonce;
        vote.choice = choice;
        vote.bump = ctx.bumps.vote;
        let pod = &mut ctx.accounts.pod;
        pod.votes[choice as usize] = pod.votes[choice as usize]
            .checked_add(1)
            .ok_or(TreasuryError::ArithmeticOverflow)?;
        Ok(())
    }

    pub fn execute_pod_allocation(
        ctx: Context<ExecutePodAllocation>,
        proposal_nonce: u64,
    ) -> Result<()> {
        require!(
            proposal_nonce == ctx.accounts.pod.proposal_nonce,
            TreasuryError::StaleAllocationProposal
        );
        let pod = &mut ctx.accounts.pod;
        require!(!pod.proposal_executed, TreasuryError::NoActiveAllocation);
        let choice = pod.proposal_choice;
        let amount = pod.proposal_amount;
        let selected = pod.votes[choice as usize];
        let other = pod.votes[1 - choice as usize];
        require!(selected > other, TreasuryError::AllocationNotApproved);

        let pod_info = pod.to_account_info();
        let recipient_info = ctx.accounts.recipient.to_account_info();
        require!(
            recipient_info.key() == pod.proposal_recipient
                && recipient_info.owner == &system_program::ID
                && recipient_info.data_is_empty()
                && recipient_info.key() != pod_info.key(),
            TreasuryError::InvalidRecipient
        );
        let remaining = pod_info
            .lamports()
            .checked_sub(amount)
            .ok_or(TreasuryError::InsufficientPodFunds)?;
        require!(
            remaining >= Rent::get()?.minimum_balance(pod_info.data_len()),
            TreasuryError::InsufficientPodFunds
        );
        let recipient_balance = recipient_info
            .lamports()
            .checked_add(amount)
            .ok_or(TreasuryError::ArithmeticOverflow)?;
        **pod_info.try_borrow_mut_lamports()? = remaining;
        **recipient_info.try_borrow_mut_lamports()? = recipient_balance;
        pod.allocated_amounts[choice as usize] = pod.allocated_amounts[choice as usize]
            .checked_add(amount)
            .ok_or(TreasuryError::ArithmeticOverflow)?;
        pod.proposal_executed = true;
        Ok(())
    }

    pub fn write_attestation(
        ctx: Context<WriteAttestation>,
        nonce: u64,
        proof_hash: [u8; 32],
    ) -> Result<()> {
        let attestation = &mut ctx.accounts.attestation;
        attestation.authority = ctx.accounts.authority.key();
        attestation.nonce = nonce;
        attestation.proof_hash = proof_hash;
        attestation.created_at = Clock::get()?.unix_timestamp;
        attestation.bump = ctx.bumps.attestation;
        Ok(())
    }
}

pub fn category_index(category: u8) -> Result<usize> {
    require!(
        (category as usize) < CATEGORY_COUNT,
        TreasuryError::InvalidCategory
    );
    Ok(category as usize)
}

pub fn checked_category_spend(limit: u64, spent: u64, amount: u64) -> Result<u64> {
    require!(amount > 0, TreasuryError::InvalidAmount);
    let next_spent = spent
        .checked_add(amount)
        .ok_or(TreasuryError::ArithmeticOverflow)?;
    require!(next_spent <= limit, TreasuryError::CategoryBudgetExceeded);
    Ok(next_spent)
}

pub fn validate_category_cap(new_cap: u64, spent_lamports: u64) -> Result<()> {
    require!(
        new_cap >= spent_lamports,
        TreasuryError::CategoryBudgetExceeded
    );
    Ok(())
}

pub fn gig_split(gross: u64, personal_bps: u16, pod_bps: u16) -> Result<(u64, u64, u64)> {
    require!(
        personal_bps <= BASIS_POINTS
            && pod_bps <= BASIS_POINTS
            && personal_bps.saturating_add(pod_bps) <= BASIS_POINTS,
        TreasuryError::InvalidGigSplit
    );
    let personal = ((gross as u128 * personal_bps as u128) / BASIS_POINTS as u128) as u64;
    let pod = ((gross as u128 * pod_bps as u128) / BASIS_POINTS as u128) as u64;
    Ok((personal, pod, gross - personal - pod))
}

#[derive(Accounts)]
pub struct InitializeVault<'info> {
    #[account(mut)]
    pub guardian: Signer<'info>,
    /// CHECK: The student key is stored as the designated vault beneficiary.
    pub student: UncheckedAccount<'info>,
    #[account(
        init,
        payer = guardian,
        space = 8 + AllowanceVault::INIT_SPACE,
        seeds = [b"allowance", guardian.key().as_ref(), student.key().as_ref()],
        bump
    )]
    pub vault: Account<'info, AllowanceVault>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct FundVault<'info> {
    #[account(mut, address = vault.guardian @ TreasuryError::UnauthorizedGuardian)]
    pub guardian: Signer<'info>,
    #[account(
        mut,
        seeds = [b"allowance", vault.guardian.as_ref(), vault.student.as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, AllowanceVault>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct StudentVault<'info> {
    #[account(address = vault.student @ TreasuryError::UnauthorizedStudent)]
    pub student: Signer<'info>,
    #[account(
        mut,
        seeds = [b"allowance", vault.guardian.as_ref(), student.key().as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, AllowanceVault>,
}

#[derive(Accounts)]
pub struct GuardianVault<'info> {
    #[account(address = vault.guardian @ TreasuryError::UnauthorizedGuardian)]
    pub guardian: Signer<'info>,
    #[account(
        mut,
        seeds = [b"allowance", guardian.key().as_ref(), vault.student.as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, AllowanceVault>,
}

#[derive(Accounts)]
pub struct RecordSpend<'info> {
    #[account(address = vault.student @ TreasuryError::UnauthorizedStudent)]
    pub student: Signer<'info>,
    #[account(
        mut,
        seeds = [b"allowance", vault.guardian.as_ref(), student.key().as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, AllowanceVault>,
    /// CHECK: Must be a writable, empty system account; checked before lamports are credited.
    #[account(mut)]
    pub recipient: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct CreatePod<'info> {
    #[account(mut)]
    pub organizer: Signer<'info>,
    #[account(
        init,
        payer = organizer,
        space = 8 + CampusPod::INIT_SPACE,
        seeds = [b"campus-pod", organizer.key().as_ref()],
        bump
    )]
    pub pod: Account<'info, CampusPod>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ContributeToPod<'info> {
    #[account(mut)]
    pub member: Signer<'info>,
    #[account(
        mut,
        seeds = [b"campus-pod", pod.organizer.as_ref()],
        bump = pod.bump
    )]
    pub pod: Account<'info, CampusPod>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ProposePodAllocation<'info> {
    #[account(address = pod.organizer @ TreasuryError::UnauthorizedOrganizer)]
    pub organizer: Signer<'info>,
    #[account(
        mut,
        seeds = [b"campus-pod", organizer.key().as_ref()],
        bump = pod.bump
    )]
    pub pod: Account<'info, CampusPod>,
    /// CHECK: The handler validates this is an empty system account and records its key.
    pub recipient: UncheckedAccount<'info>,
}

#[derive(Accounts)]
#[instruction(proposal_nonce: u64)]
pub struct VoteOnAllocation<'info> {
    #[account(mut)]
    pub voter: Signer<'info>,
    #[account(
        mut,
        seeds = [b"campus-pod", pod.organizer.as_ref()],
        bump = pod.bump
    )]
    pub pod: Account<'info, CampusPod>,
    #[account(
        init,
        payer = voter,
        space = 8 + PodVote::INIT_SPACE,
        seeds = [
            b"pod-vote",
            pod.key().as_ref(),
            proposal_nonce.to_le_bytes().as_ref(),
            voter.key().as_ref()
        ],
        bump
    )]
    pub vote: Account<'info, PodVote>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ExecutePodAllocation<'info> {
    #[account(address = pod.organizer @ TreasuryError::UnauthorizedOrganizer)]
    pub organizer: Signer<'info>,
    #[account(
        mut,
        seeds = [b"campus-pod", organizer.key().as_ref()],
        bump = pod.bump
    )]
    pub pod: Account<'info, CampusPod>,
    /// CHECK: Must be a writable, empty system account; checked before lamports are credited.
    #[account(mut)]
    pub recipient: UncheckedAccount<'info>,
}

#[derive(Accounts)]
#[instruction(nonce: u64)]
pub struct WriteAttestation<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = 8 + ResearchAttestation::INIT_SPACE,
        seeds = [b"research-proof", authority.key().as_ref(), nonce.to_le_bytes().as_ref()],
        bump
    )]
    pub attestation: Account<'info, ResearchAttestation>,
    pub system_program: Program<'info, System>,
}

#[account]
#[derive(InitSpace)]
pub struct AllowanceVault {
    pub guardian: Pubkey,
    pub student: Pubkey,
    pub category_budgets: [u64; CATEGORY_COUNT],
    pub category_spent: [u64; CATEGORY_COUNT],
    pub pending_request: bool,
    pub request_category: u8,
    pub request_amount_ksh: u64,
    pub gig_personal_total: u64,
    pub gig_pod_total: u64,
    pub gig_available_total: u64,
    pub streak_days: u32,
    pub last_checkin_day: i64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct CampusPod {
    pub organizer: Pubkey,
    #[max_len(40)]
    pub campus_name: String,
    pub total_contributions: u64,
    pub votes: [u64; 2],
    pub allocated_amounts: [u64; 2],
    pub proposal_amount: u64,
    pub proposal_recipient: Pubkey,
    pub proposal_choice: u8,
    pub proposal_nonce: u64,
    pub proposal_executed: bool,
    #[max_len(32)]
    pub members: Vec<PodMember>,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, InitSpace)]
pub struct PodMember {
    pub wallet: Pubkey,
    pub contributed: u64,
}

#[account]
#[derive(InitSpace)]
pub struct PodVote {
    pub voter: Pubkey,
    pub proposal_nonce: u64,
    pub choice: u8,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct ResearchAttestation {
    pub authority: Pubkey,
    pub nonce: u64,
    pub proof_hash: [u8; 32],
    pub created_at: i64,
    pub bump: u8,
}

#[error_code]
pub enum TreasuryError {
    #[msg("The amount must be greater than zero.")]
    InvalidAmount,
    #[msg("The category index is invalid.")]
    InvalidCategory,
    #[msg("The category monthly cap would be exceeded.")]
    CategoryBudgetExceeded,
    #[msg("The vault does not have enough spendable SOL.")]
    InsufficientVaultFunds,
    #[msg("The recipient must be a writable system account.")]
    InvalidRecipient,
    #[msg("A request is already awaiting guardian review.")]
    RequestAlreadyPending,
    #[msg("There is no pending request.")]
    NoPendingRequest,
    #[msg("The request category does not match the approval category.")]
    RequestCategoryMismatch,
    #[msg("Gig allocation percentages must total no more than 100%.")]
    InvalidGigSplit,
    #[msg("Arithmetic overflow.")]
    ArithmeticOverflow,
    #[msg("The student has already checked in today.")]
    AlreadyCheckedIn,
    #[msg("Campus name is empty or longer than 40 UTF-8 bytes.")]
    InvalidCampusName,
    #[msg("This pod has reached its 32-member capacity.")]
    PodMemberLimitReached,
    #[msg("Vote choice must be 0 or 1.")]
    InvalidVoteChoice,
    #[msg("There is no active allocation proposal.")]
    NoActiveAllocation,
    #[msg("This vote or execution references a stale proposal.")]
    StaleAllocationProposal,
    #[msg("The selected allocation does not have a majority.")]
    AllocationNotApproved,
    #[msg("The pod does not have enough spendable SOL.")]
    InsufficientPodFunds,
    #[msg("Only the configured guardian can perform this action.")]
    UnauthorizedGuardian,
    #[msg("Only the configured student can perform this action.")]
    UnauthorizedStudent,
    #[msg("Only the pod organizer can execute an allocation.")]
    UnauthorizedOrganizer,
    #[msg("Only a recorded pod member can vote.")]
    UnauthorizedPodMember,
}
