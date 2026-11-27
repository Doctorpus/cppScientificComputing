/* ============================================================
   SciCompC++ — lightweight C++ syntax highlighter
   Regex tokenizer, zero dependencies.
   ============================================================ */
(function () {
  "use strict";

  window.SCU = window.SCU || {};

  const KW = [
    "alignas","alignof","and","asm","auto","break","case","catch","class","co_await","co_return","co_yield",
    "concept","const","consteval","constexpr","constinit","const_cast","continue","decltype","default","delete",
    "do","dynamic_cast","else","enum","explicit","export","extern","for","friend","goto","if","inline","mutable",
    "namespace","new","noexcept","not","operator","or","override","private","protected","public","register",
    "reinterpret_cast","requires","return","sizeof","static","static_assert","static_cast","struct","switch",
    "template","this","thread_local","throw","try","typedef","typeid","typename","union","using","virtual",
    "volatile","while","xor","final","true","false","nullptr","NULL"
  ].join("\\b|");

  const TYPES = [
    "bool","char","char8_t","char16_t","char32_t","double","float","int","long","short","signed","unsigned",
    "void","wchar_t","size_t","ssize_t","int8_t","int16_t","int32_t","int64_t","uint8_t","uint16_t","uint32_t",
    "uint64_t","string","vector","array","map","unordered_map","set","unordered_set","pair","tuple","optional",
    "complex","valarray","span","function","unique_ptr","shared_ptr","atomic","mutex","ostream","istream"
  ].join("\\b|");

  const TOKEN = new RegExp(
    "(\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/)" +              // 1 comment
    "|(\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*')" +    // 2 string
    "|(^[ \\t]*#[A-Za-z_]+)" +                               // 3 preprocessor
    "|\\b(" + KW + ")\\b" +                                  // 4 keyword
    "|\\b(" + TYPES + ")\\b" +                               // 5 type
    "|\\b(0[xX][0-9a-fA-F]+|\\d[\\d.'eE+-]*[fFuUlL]*)" +     // 6 number
    "|([A-Za-z_]\\w*)(?=\\s*\\()",                          // 7 function call
    "gm");

  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  SCU.highlight = function (code, lang) {
    if (lang && lang !== "cpp" && lang !== "c") return esc(code);
    let out = "", last = 0, m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(code)) !== null) {
      out += esc(code.slice(last, m.index));
      if (m[1]) out += '<span class="tok-com">' + esc(m[1]) + "</span>";
      else if (m[2]) out += '<span class="tok-str">' + esc(m[2]) + "</span>";
      else if (m[3]) out += '<span class="tok-pre">' + esc(m[3]) + "</span>";
      else if (m[4]) out += '<span class="tok-kw">' + esc(m[4]) + "</span>";
      else if (m[5]) out += '<span class="tok-type">' + esc(m[5]) + "</span>";
      else if (m[6]) out += '<span class="tok-num">' + esc(m[6]) + "</span>";
      else if (m[7]) out += '<span class="tok-fn">' + esc(m[7]) + "</span>";
      last = m.index + m[0].length;
    }
    out += esc(code.slice(last));
    return out;
  };
})();
