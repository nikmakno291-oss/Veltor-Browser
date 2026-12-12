#pragma once
#include <cstddef>
#include <string>
#include <string_view>
#include <vector>

namespace veltor {
struct HtmlToken {
    enum class Kind { Text, StartTag, EndTag, Comment };
    Kind kind;
    std::string name;
    std::string value;
};
struct Limits {
    std::size_t max_input_bytes = 8 * 1024 * 1024;
    std::size_t max_tokens = 200000;
};
bool is_web_url(std::string_view value);
std::vector<HtmlToken> tokenize_html(std::string_view input, Limits limits = {});
}
