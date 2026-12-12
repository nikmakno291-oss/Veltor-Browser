#include "veltor/core.hpp"
#include "veltor/resource_guard.h"
#include <cassert>
#include <iostream>
int main() {
    using namespace veltor;
    assert(veltor_within_resource_budget(1024, 2048) == 1);
    assert(veltor_within_resource_budget(2049, 2048) == 0);
    assert(is_web_url("https://example.com/path"));
    assert(is_web_url("HTTP://example.com"));
    assert(!is_web_url("javascript:alert(1)"));
    assert(!is_web_url("https://user@example.com"));
    const auto tokens = tokenize_html("<p>Hello</p><!--x-->");
    assert(tokens.size() == 4);
    assert(tokens[0].kind == HtmlToken::Kind::StartTag);
    assert(tokens[1].kind == HtmlToken::Kind::Text);
    assert(tokens[2].kind == HtmlToken::Kind::EndTag);
    assert(tokens[3].kind == HtmlToken::Kind::Comment);
    std::cout << "Veltor C++ core OK\n";
}
