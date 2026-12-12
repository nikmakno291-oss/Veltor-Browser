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
    assert(!is_web_url("https://"));
    assert(!is_web_url("https://example.com:70000"));
    assert(!is_web_url("https://bad_host.example"));
    assert(is_web_url("https://example.com/path@query"));
    assert(is_web_url("https://[::1]:8443/"));

    const auto quoted = tokenize_html("<a title='text > more'>link</a>");
    assert(quoted.size() == 3);
    assert(quoted[0].kind == HtmlToken::Kind::StartTag);
    assert(quoted[0].value.find("text > more") != std::string::npos);
    const auto malformed = tokenize_html("<a title='unterminated <p>text");
    assert(malformed.size() == 1);
    assert(malformed[0].kind == HtmlToken::Kind::Text);

    const auto tokens = tokenize_html("<p>Hello</p><!--x-->");
    assert(tokens.size() == 4);
    assert(tokens[0].kind == HtmlToken::Kind::StartTag);
    assert(tokens[1].kind == HtmlToken::Kind::Text);
    assert(tokens[2].kind == HtmlToken::Kind::EndTag);
    assert(tokens[3].kind == HtmlToken::Kind::Comment);
    std::cout << "Veltor C++ core OK\n";
}
