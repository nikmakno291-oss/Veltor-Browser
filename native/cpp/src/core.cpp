#include "veltor/core.hpp"
#include <algorithm>
#include <cctype>
#include <stdexcept>

namespace veltor {
bool is_web_url(std::string_view value) {
    auto starts = [value](std::string_view prefix) {
        return value.size() >= prefix.size() &&
          std::equal(prefix.begin(), prefix.end(), value.begin(),
            [](char a, char b) {
                return std::tolower(static_cast<unsigned char>(a)) ==
                       std::tolower(static_cast<unsigned char>(b));
            });
    };
    if (!(starts("https://") || starts("http://"))) return false;
    const auto offset = value.find("://") + 3;
    if (offset >= value.size()) return false;
    const auto end = value.find_first_of("/?#", offset);
    const auto authority = value.substr(offset, end == std::string_view::npos ? value.size() - offset : end - offset);
    return !authority.empty() && authority.find_first_of(" @\\\\") == std::string_view::npos;
}

std::vector<HtmlToken> tokenize_html(std::string_view input, Limits limits) {
    if (input.size() > limits.max_input_bytes) throw std::length_error("HTML input limit exceeded");
    std::vector<HtmlToken> tokens;
    std::size_t cursor = 0;
    auto push = [&](HtmlToken token) {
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
        } else if (input[cursor] == '<') {
            const auto end = input.find('>', cursor + 1);
            if (end == std::string_view::npos) {
                push({HtmlToken::Kind::Text, {}, "<"});
                ++cursor;
                continue;
            }
            auto raw = input.substr(cursor + 1, end - cursor - 1);
            bool closing = !raw.empty() && raw.front() == '/';
            if (closing) raw.remove_prefix(1);
            while (!raw.empty() && std::isspace(static_cast<unsigned char>(raw.front()))) raw.remove_prefix(1);
            std::size_t name_end = 0;
            while (name_end < raw.size() && (std::isalnum(static_cast<unsigned char>(raw[name_end])) || raw[name_end] == '-' || raw[name_end] == ':')) ++name_end;
            if (name_end == 0) push({HtmlToken::Kind::Text, {}, std::string(input.substr(cursor, end - cursor + 1))});
            else push({closing ? HtmlToken::Kind::EndTag : HtmlToken::Kind::StartTag, std::string(raw.substr(0, name_end)), std::string(raw.substr(name_end))});
            cursor = end + 1;
        } else {
            const auto end = input.find('<', cursor);
            const auto stop = end == std::string_view::npos ? input.size() : end;
            push({HtmlToken::Kind::Text, {}, std::string(input.substr(cursor, stop - cursor))});
            cursor = stop;
        }
    }
    return tokens;
}
}
