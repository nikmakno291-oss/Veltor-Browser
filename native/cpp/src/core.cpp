#include "veltor/core.hpp"
#include <algorithm>
#include <charconv>
#include <cctype>
#include <stdexcept>
#include <utility>

namespace veltor {
namespace {
bool is_valid_port(std::string_view value) {
    if (value.empty() || value.size() > 5) return false;
    unsigned int port = 0;
    const auto result = std::from_chars(value.data(), value.data() + value.size(), port);
    return result.ec == std::errc{} && result.ptr == value.data() + value.size() &&
           port >= 1 && port <= 65535;
}

bool is_valid_dns_name(std::string_view host) {
    if (host.empty() || host.size() > 253 || host.front() == '.' || host.back() == '.') return false;
    std::size_t start = 0;
    while (start < host.size()) {
        const auto end = host.find('.', start);
        const auto label = host.substr(start, end == std::string_view::npos ? host.size() - start : end - start);
        if (label.empty() || label.size() > 63 ||
            !std::isalnum(static_cast<unsigned char>(label.front())) ||
            !std::isalnum(static_cast<unsigned char>(label.back()))) return false;
        for (const char ch : label) {
            const auto value = static_cast<unsigned char>(ch);
            if (!std::isalnum(value) && ch != '-') return false;
        }
        if (end == std::string_view::npos) break;
        start = end + 1;
    }
    return true;
}

bool is_valid_authority(std::string_view authority) {
    if (authority.empty() || authority.find_first_of(" @\\\\\t\r\n") != std::string_view::npos) return false;

    if (authority.front() == '[') {
        const auto close = authority.find(']');
        if (close == std::string_view::npos || close <= 1) return false;
        const auto address = authority.substr(1, close - 1);
        if (address.find(':') == std::string_view::npos) return false;
        for (const char ch : address) {
            if (!std::isxdigit(static_cast<unsigned char>(ch)) && ch != ':' && ch != '.') return false;
        }
        const auto remainder = authority.substr(close + 1);
        return remainder.empty() ||
               (remainder.front() == ':' && is_valid_port(remainder.substr(1)));
    }

    const auto colon = authority.rfind(':');
    const auto host = colon == std::string_view::npos ? authority : authority.substr(0, colon);
    if (colon != std::string_view::npos && !is_valid_port(authority.substr(colon + 1))) return false;
    return is_valid_dns_name(host);
}

std::size_t find_tag_end(std::string_view input, std::size_t start) {
    char quote = '\0';
    for (std::size_t index = start; index < input.size(); ++index) {
        const char ch = input[index];
        if (quote != '\0') {
            if (ch == quote) quote = '\0';
        } else if (ch == '"' || ch == '\'') {
            quote = ch;
        } else if (ch == '>') {
            return index;
        }
    }
    return std::string_view::npos;
}
}

bool is_web_url(std::string_view value) {
    const auto starts = [value](std::string_view prefix) {
        return value.size() >= prefix.size() &&
          std::equal(prefix.begin(), prefix.end(), value.begin(),
            [](char a, char b) {
                return std::tolower(static_cast<unsigned char>(a)) ==
                       std::tolower(static_cast<unsigned char>(b));
            });
    };
    if (!(starts("https://") || starts("http://"))) return false;

    for (const char ch : value) {
        const auto byte = static_cast<unsigned char>(ch);
        if (std::iscntrl(byte) || std::isspace(byte) || ch == '\\\\') return false;
    }

    const auto offset = value.find("://") + 3;
    if (offset >= value.size()) return false;
    const auto end = value.find_first_of("/?#", offset);
    const auto authority = value.substr(offset, end == std::string_view::npos ? value.size() - offset : end - offset);
    return is_valid_authority(authority);
}

std::vector<HtmlToken> tokenize_html(std::string_view input, Limits limits) {
    if (input.size() > limits.max_input_bytes) throw std::length_error("HTML input limit exceeded");
    std::vector<HtmlToken> tokens;
    std::size_t cursor = 0;
    const auto push = [&](HtmlToken token) {
        if (tokens.size() >= limits.max_tokens) throw std::length_error("HTML token limit exceeded");
        tokens.push_back(std::move(token));
    };

    while (cursor < input.size()) {
        if (input.substr(cursor, 4) == "<!--") {
            const auto end = input.find("-->", cursor + 4);
            const auto stop = end == std::string_view::npos ? input.size() : end + 3;
            const auto content_end = end == std::string_view::npos ? input.size() : end;
            push({HtmlToken::Kind::Comment, {}, std::string(input.substr(cursor + 4, content_end - cursor - 4))});
            cursor = stop;
            continue;
        }

        if (input[cursor] != '<') {
            const auto end = input.find('<', cursor);
            const auto stop = end == std::string_view::npos ? input.size() : end;
            push({HtmlToken::Kind::Text, {}, std::string(input.substr(cursor, stop - cursor))});
            cursor = stop;
            continue;
        }

        const auto end = find_tag_end(input, cursor + 1);
        if (end == std::string_view::npos) {
            push({HtmlToken::Kind::Text, {}, std::string(input.substr(cursor))});
            break;
        }

        const auto rawToken = input.substr(cursor + 1, end - cursor - 1);
        if (!rawToken.empty() && rawToken.front() == '!') {
            push({HtmlToken::Kind::Comment, {}, std::string(rawToken)});
            cursor = end + 1;
            continue;
        }

        auto raw = rawToken;
        bool closing = !raw.empty() && raw.front() == '/';
        if (closing) raw.remove_prefix(1);
        while (!raw.empty() && std::isspace(static_cast<unsigned char>(raw.front()))) raw.remove_prefix(1);

        std::size_t nameEnd = 0;
        while (nameEnd < raw.size() &&
               (std::isalnum(static_cast<unsigned char>(raw[nameEnd])) ||
                raw[nameEnd] == '-' || raw[nameEnd] == ':')) ++nameEnd;

        if (nameEnd == 0) {
            push({HtmlToken::Kind::Text, {}, std::string(input.substr(cursor, end - cursor + 1))});
        } else {
            push({closing ? HtmlToken::Kind::EndTag : HtmlToken::Kind::StartTag,
                  std::string(raw.substr(0, nameEnd)),
                  std::string(raw.substr(nameEnd))});
        }
        cursor = end + 1;
    }
    return tokens;
}
}
