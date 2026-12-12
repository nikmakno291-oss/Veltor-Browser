//! Safe, dependency-free primitives for the Veltor native engine.

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ResourcePolicy {
    pub max_document_bytes: usize,
    pub max_nodes: usize,
    pub allow_data_urls: bool,
}

impl Default for ResourcePolicy {
    fn default() -> Self {
        Self {
            max_document_bytes: 8 * 1024 * 1024,
            max_nodes: 20_000,
            allow_data_urls: false,
        }
    }
}

fn valid_port(value: &str) -> bool {
    if value.is_empty() || value.len() > 5 || !value.bytes().all(|byte| byte.is_ascii_digit()) {
        return false;
    }
    value.parse::<u32>().is_ok_and(|port| (1..=65535).contains(&port))
}

fn valid_dns_name(host: &str) -> bool {
    let host = host.strip_suffix('.').unwrap_or(host);
    if host.is_empty() || host.len() > 253 {
        return false;
    }

    host.split('.').all(|label| {
        !label.is_empty()
            && label.len() <= 63
            && label.as_bytes()[0].is_ascii_alphanumeric()
            && label.as_bytes()[label.len() - 1].is_ascii_alphanumeric()
            && label
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
    })
}

fn valid_ipv6_literal(value: &str) -> bool {
    value.contains(':')
        && !value.is_empty()
        && value
            .bytes()
            .all(|byte| byte.is_ascii_hexdigit() || byte == b':' || byte == b'.')
}

fn valid_authority(authority: &str) -> bool {
    if authority.is_empty() || authority.contains('@') || authority.contains('\\') {
        return false;
    }

    if let Some(after_open) = authority.strip_prefix('[') {
        let Some(close) = after_open.find(']') else {
            return false;
        };
        let address = &after_open[..close];
        if !valid_ipv6_literal(address) {
            return false;
        }
        let remainder = &after_open[close + 1..];
        return remainder.is_empty()
            || remainder
                .strip_prefix(':')
                .is_some_and(valid_port);
    }

    if authority.matches(':').count() > 1 {
        return false;
    }

    if let Some((host, port)) = authority.rsplit_once(':') {
        valid_dns_name(host) && valid_port(port)
    } else {
        valid_dns_name(authority)
    }
}

fn is_http_url(url: &str) -> bool {
    if url.trim() != url
        || url.chars().any(|ch| ch.is_control() || ch.is_whitespace() || ch == '\\')
    {
        return false;
    }

    let Some((scheme, remainder)) = url.split_once("://") else {
        return false;
    };
    if !scheme.eq_ignore_ascii_case("http") && !scheme.eq_ignore_ascii_case("https") {
        return false;
    }

    let authority_end = remainder
        .find(|ch| ch == '/' || ch == '?' || ch == '#')
        .unwrap_or(remainder.len());
    valid_authority(&remainder[..authority_end])
}

impl ResourcePolicy {
    pub fn accepts_document(&self, bytes: usize) -> bool {
        bytes <= self.max_document_bytes
    }

    pub fn accepts_nodes(&self, nodes: usize) -> bool {
        nodes <= self.max_nodes
    }

    pub fn accepts_url(&self, url: &str) -> bool {
        if is_http_url(url) {
            return true;
        }

        self.allow_data_urls
            && url.len() <= self.max_document_bytes
            && url
                .get(..5)
                .is_some_and(|prefix| prefix.eq_ignore_ascii_case("data:"))
            && !url.chars().any(|ch| ch.is_control())
    }
}

pub fn decode_numeric_entity(entity: &str) -> Option<char> {
    let digits = entity.strip_prefix("&#")?;
    let digits = digits.strip_suffix(';').unwrap_or(digits);
    if digits.is_empty() || digits.contains(';') {
        return None;
    }

    let value = if let Some(hex) = digits.strip_prefix('x').or_else(|| digits.strip_prefix('X')) {
        u32::from_str_radix(hex, 16).ok()?
    } else {
        digits.parse::<u32>().ok()?
    };

    if value == 0 {
        return None;
    }
    char::from_u32(value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn enforces_document_and_node_budgets() {
        let policy = ResourcePolicy::default();
        assert!(policy.accepts_document(1024));
        assert!(!policy.accepts_document(9 * 1024 * 1024));
        assert!(policy.accepts_nodes(20_000));
        assert!(!policy.accepts_nodes(20_001));
    }

    #[test]
    fn validates_http_urls_and_authorities() {
        let policy = ResourcePolicy::default();
        assert!(policy.accepts_url("https://example.org"));
        assert!(policy.accepts_url("https://example.org/a@b?q=x"));
        assert!(policy.accepts_url("https://example.org:443/path"));
        assert!(policy.accepts_url("https://[::1]:8443/"));
        assert!(!policy.accepts_url("javascript:alert(1)"));
        assert!(!policy.accepts_url("https://user@example.org"));
        assert!(!policy.accepts_url("https://"));
        assert!(!policy.accepts_url("https://example.org:70000"));
        assert!(!policy.accepts_url("https://bad_host.example"));
        assert!(!policy.accepts_url(" https://example.org"));
    }

    #[test]
    fn data_urls_are_rejected_unless_explicitly_enabled() {
        let default_policy = ResourcePolicy::default();
        assert!(!default_policy.accepts_url("data:text/plain,hello"));

        let enabled_policy = ResourcePolicy {
            allow_data_urls: true,
            ..ResourcePolicy::default()
        };
        assert!(enabled_policy.accepts_url("data:text/plain,hello"));
        assert!(!enabled_policy.accepts_url("data:text/plain,hello\n"));
    }

    #[test]
    fn decodes_numeric_entities_without_invalid_null_or_surrogate_values() {
        assert_eq!(decode_numeric_entity("&#65;"), Some('A'));
        assert_eq!(decode_numeric_entity("&#x1F680;"), Some('🚀'));
        assert_eq!(decode_numeric_entity("&#xD800;"), None);
        assert_eq!(decode_numeric_entity("&#0;"), None);
        assert_eq!(decode_numeric_entity("&#65;;"), None);
    }
}
