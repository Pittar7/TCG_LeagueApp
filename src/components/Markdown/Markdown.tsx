import ReactMarkdown, { type Components } from "react-markdown";
import styles from "./Markdown.module.css";

// Nagłówki z treści zaczynają się od h3, bo strona ma już h1 i h2 sekcji.
const components: Components = {
  h1: ({ children }) => <h3>{children}</h3>,
  h2: ({ children }) => <h3>{children}</h3>,
  h3: ({ children }) => <h4>{children}</h4>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow">
      {children}
    </a>
  ),
};

/**
 * Tekst w Markdownie (np. zasady sezonu). HTML w treści nie jest wykonywany (react-markdown
 * go pomija), a obrazki są wyłączone, żeby treść nie ładowała niczego z zewnątrz.
 */
export function Markdown({ children }: { children: string }) {
  return (
    <div className={styles.markdown}>
      <ReactMarkdown components={components} disallowedElements={["img"]} skipHtml>
        {children}
      </ReactMarkdown>
    </div>
  );
}
