use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};

use crate::brokers::Broker;
use crate::legal::{self, ProfileField};
use crate::store::Exposure;
use crate::vault::Profile;

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct RemovalKit {
    pub broker_id: String,
    pub broker_name: String,
    pub category: String,
    pub opt_out_url: String,
    pub website: String,
    /// form | email | form_or_email
    pub method: String,
    pub email: Option<String>,
    pub search_url: Option<String>,
    pub steps: Vec<String>,
    pub requirements: Vec<String>,
    pub avg_days: u32,
    pub follow_up_days: u32,
    pub difficulty: String,
    pub notes: String,
    pub legal_basis: String,
    pub legal_summary: String,
    pub legal_citation: String,
    pub authority: String,
    pub authority_url: String,
    pub deadline_days: u32,
    pub jurisdiction_code: String,
    pub country_name: String,
    pub email_subject: String,
    pub email_body: String,
    pub escalation_subject: String,
    pub escalation_body: String,
    pub profile_fields: Vec<ProfileField>,
    pub listing_url: Option<String>,
    pub legal_deadline: Option<String>,
}

fn add_days(base_iso: &str, days: i64) -> Option<String> {
    let base = DateTime::parse_from_rfc3339(base_iso).ok()?;
    let target = base.with_timezone(&Utc) + Duration::days(days);
    Some(target.format("%Y-%m-%d").to_string())
}

pub fn build_kit(broker: &Broker, profile: &Profile, exposure: &Exposure) -> RemovalKit {
    let j = legal::jurisdiction(&profile.normalized_country(), &profile.normalized_us_state());
    let listing_url = exposure
        .profile_url
        .clone()
        .filter(|u| !u.trim().is_empty());

    let (email_subject, email_body) =
        legal::build_deletion_email(profile, &broker.name, &j, listing_url.as_deref());
    let (escalation_subject, escalation_body) = legal::build_escalation_email(
        profile,
        &broker.name,
        &j,
        exposure.submitted_at.as_deref(),
        &exposure.confirmation_ref,
        listing_url.as_deref(),
    );

    let legal_deadline = exposure
        .submitted_at
        .as_deref()
        .and_then(|s| add_days(s, j.deadline_days as i64));

    RemovalKit {
        broker_id: broker.id.clone(),
        broker_name: broker.name.clone(),
        category: broker.category.clone(),
        opt_out_url: broker.opt_out_url.clone(),
        website: broker.website.clone(),
        method: broker.method.clone(),
        email: broker.email.clone(),
        search_url: broker.search_url.clone(),
        steps: broker.steps.clone(),
        requirements: broker.requirements.clone(),
        avg_days: broker.avg_days,
        follow_up_days: broker.follow_up_days,
        difficulty: broker.difficulty.clone(),
        notes: broker.notes.clone(),
        legal_basis: j.law.clone(),
        legal_summary: j.summary.clone(),
        legal_citation: j.citation.clone(),
        authority: j.authority.clone(),
        authority_url: j.authority_url.clone(),
        deadline_days: j.deadline_days,
        jurisdiction_code: j.code.clone(),
        country_name: j.country_name.clone(),
        email_subject,
        email_body,
        escalation_subject,
        escalation_body,
        profile_fields: legal::profile_fields(profile, listing_url.as_deref()),
        listing_url,
        legal_deadline,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::brokers::get_broker;

    fn exposure() -> Exposure {
        Exposure {
            id: "e1".into(),
            broker_id: "192-com".into(),
            profile_url: Some("https://www.192.com/atoz/people/x".into()),
            status: "submitted".into(),
            confidence: 100,
            matched_fields: vec!["You confirmed this profile".into()],
            source: "guided".into(),
            note: String::new(),
            confirmation_ref: "ABC123".into(),
            found_at: "2026-12-01T10:00:00Z".into(),
            submitted_at: Some("2026-12-02T10:00:00Z".into()),
            follow_up_at: Some("2026-12-16T10:00:00Z".into()),
            resolved_at: None,
            updated_at: "2026-12-02T10:00:00Z".into(),
        }
    }

    fn profile(country: &str, state: &str) -> Profile {
        Profile {
            full_name: "Alex Morgan".into(),
            emails: vec!["alex@example.com".into()],
            country: country.into(),
            us_state: state.into(),
            ..Default::default()
        }
    }

    #[test]
    fn kit_for_uk_broker_uses_uk_gdpr_and_deadline() {
        let broker = get_broker("192-com").unwrap();
        let kit = build_kit(&broker, &profile("GB", ""), &exposure());
        assert_eq!(kit.jurisdiction_code, "GB");
        assert_eq!(kit.deadline_days, 30);
        assert_eq!(kit.legal_deadline.as_deref(), Some("2027-01-01"));
        assert!(kit.email_body.contains("UK GDPR"));
        assert!(kit.escalation_body.contains("ABC123"));
        assert!(kit.escalation_subject.contains("Follow-up"));
        assert!(kit.steps.len() >= 3);
        assert!(kit.email.as_deref().unwrap_or("").is_empty());
        let field = kit
            .profile_fields
            .iter()
            .find(|f| f.label == "Listing URL")
            .unwrap();
        assert_eq!(field.value, "https://www.192.com/atoz/people/x");
    }

    #[test]
    fn kit_for_california_user_uses_ccpa() {
        let broker = get_broker("spokeo").unwrap();
        let mut exp = exposure();
        exp.broker_id = "spokeo".into();
        let kit = build_kit(&broker, &profile("US", "CA"), &exp);
        assert_eq!(kit.jurisdiction_code, "US-CA");
        assert_eq!(kit.deadline_days, 45);
        assert_eq!(kit.legal_deadline.as_deref(), Some("2027-01-16"));
        assert!(kit.email_body.contains("CCPA"));
        assert!(kit.email_body.contains("1798.105"));
    }

    #[test]
    fn kit_for_german_user_uses_gdpr() {
        let broker = get_broker("zoominfo").unwrap();
        let mut exp = exposure();
        exp.broker_id = "zoominfo".into();
        let kit = build_kit(&broker, &profile("DE", ""), &exp);
        assert_eq!(kit.jurisdiction_code, "DE");
        assert!(kit.email_body.contains("GDPR"));
        assert!(kit.email_body.contains("Germany"));
    }

    #[test]
    fn kit_without_submission_has_no_deadline() {
        let broker = get_broker("nuwber").unwrap();
        let mut exp = exposure();
        exp.broker_id = "nuwber".into();
        exp.submitted_at = None;
        let kit = build_kit(&broker, &profile("US", "TX"), &exp);
        assert!(kit.legal_deadline.is_none());
        assert_eq!(kit.jurisdiction_code, "US");
    }
}
