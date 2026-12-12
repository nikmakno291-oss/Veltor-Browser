//! Safe, dependency-free primitives for the Veltor native engine.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ResourcePolicy {
    pub max_document_bytes: usize,
    pub max_nodes: usize,
    pub allow_data_urls: bool,
}
impl Default for ResourcePolicy {
    fn default() -> Self {
        Self { max_document_bytes: 8 * 1024 * 1024, max_nodes: 200_000, allow_data_urls: false }
    }
}
impl ResourcePolicy {
    pub fn accepts_document(&self, bytes: usize) -> bool {
        bytes <= self.max_document_bytes
    }
    pub fn accepts_url(&self, url: &str) -> bool {
        let lower = url.trim().to_ascii_lowercase();
        (lower.starts_with("https://") || lower.starts_with("http://"))
            && !lower.contains('@')
            && !lower.chars().any(char::is_control)
    }
}
pub fn decode_numeric_entity(entity: &str) -> Option<char> {
    let digits = entity.strip_prefix("&#")?;
    let value = if let Some(hex) = digits.strip_prefix('x').or_else(|| digits.strip_prefix('X')) {
        u32::from_str_radix(hex.trim_end_matches(';'), 16).ok()?
    } else {
        digits.trim_end_matches(';').parse::<u32>().ok()?
    };
    char::from_u32(value)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn enforces_document_budget() {
        let policy = ResourcePolicy::default();
        assert!(policy.accepts_document(1024));
        assert!(!policy.accepts_document(9 * 1024 * 1024));
    }
    #[test]
    fn rejects_unsafe_schemes_and_credentials() {
        let policy = ResourcePolicy::default();
        assert!(policy.accepts_url("https://example.org"));
        assert!(!policy.accepts_url("javascript:alert(1)"));
        assert!(!policy.accepts_url("https://user@example.org"));
    }
    #[test]
    fn decodes_numeric_entities() {
        assert_eq!(decode_numeric_entity("&#65;"), Some('A'));
        assert_eq!(decode_numeric_entity("&#x1F680;"), Some('🚀'));
        assert_eq!(decode_numeric_entity("&#xD800;"), None);
    }
}
