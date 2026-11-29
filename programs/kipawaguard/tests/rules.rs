use kipawaguard::{category_index, checked_category_spend, gig_split, validate_category_cap};

#[test]
fn gig_split_preserves_all_earnings() {
    let (personal, pod, available) = gig_split(4_000, 1_500, 1_000).unwrap();
    assert_eq!((personal, pod, available), (600, 400, 3_000));
    assert_eq!(personal + pod + available, 4_000);
}

#[test]
fn gig_split_rejects_allocation_over_one_hundred_percent() {
    assert!(gig_split(4_000, 7_500, 3_000).is_err());
}

#[test]
fn gig_split_rounding_keeps_remainder_available() {
    let (personal, pod, available) = gig_split(101, 1_500, 1_000).unwrap();
    assert_eq!(personal + pod + available, 101);
}

#[test]
fn category_indices_are_bounded() {
    assert_eq!(category_index(0).unwrap(), 0);
    assert_eq!(category_index(3).unwrap(), 3);
    assert!(category_index(4).is_err());
}

#[test]
fn category_spend_stays_within_the_cap() {
    assert_eq!(checked_category_spend(1_000, 700, 300).unwrap(), 1_000);
    assert!(checked_category_spend(1_000, 700, 301).is_err());
}

#[test]
fn category_spend_rejects_zero_and_overflow() {
    assert!(checked_category_spend(1_000, 700, 0).is_err());
    assert!(checked_category_spend(u64::MAX, u64::MAX, 1).is_err());
}

#[test]
fn approved_lamport_cap_must_cover_existing_spend() {
    assert!(validate_category_cap(1_000, 900).is_ok());
    assert!(validate_category_cap(899, 900).is_err());
}
