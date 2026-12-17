import { Fragment } from "react";

const INLINE_TOKEN_REGEX =
  /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>()]+|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;

const MD_LINK_REGEX = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/;

function splitTrailingPunctuation(url: string): {
  cleanUrl: string;
  trailing: string;
} {
  const match = url.match(/^(.*?)([.,!?;:]+)$/);
  if (!match) return { cleanUrl: url, trailing: "" };
  return { cleanUrl: match[1], trailing: match[2] };
}

function renderInlineTokens(line: string) {
  return line.split(INLINE_TOKEN_REGEX).map((part, index) => {
    const mdLink = part.match(MD_LINK_REGEX);
    if (mdLink) {
      return (
        <a
          key={index}
          href={mdLink[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium underline decoration-current/45 underline-offset-2 hover:opacity-80"
        >
          {mdLink[1]}
        </a>
      );
    }

    if (part.startsWith("http://") || part.startsWith("https://")) {
      const { cleanUrl, trailing } = splitTrailingPunctuation(part);
      return (
        <Fragment key={index}>
          <a
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all font-medium underline decoration-current/45 underline-offset-2 hover:opacity-80"
          >
            {cleanUrl}
          </a>
          {trailing}
        </Fragment>
      );
    }

    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={index} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <strong key={index} className="font-semibold">
          {part.slice(1, -1)}
        </strong>
      );
    }

    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={index}
          className="rounded bg-slate-900/10 px-1.5 py-0.5 font-mono text-[12px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    return <Fragment key={index}>{part}</Fragment>;
  });
}

export function MarkdownText({ content }: { content: string }) {
  const lines = content.split("\n");

  return (
    <div className="space-y-1">
      {lines.map((line, index) => {
        const bulletMatch = line.match(/^\s*[-*]\s+(.+)$/);
        if (bulletMatch) {
          return (
            <div key={index} className="flex items-start gap-2 pl-0.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-60" />
              <div className="min-w-0 flex-1">
                {renderInlineTokens(bulletMatch[1])}
              </div>
            </div>
          );
        }

        const numberMatch = line.match(/^\s*(\d+)\.\s+(.+)$/);
        if (numberMatch) {
          return (
            <div key={index} className="flex items-start gap-2 pl-0.5">
              <span className="shrink-0 font-semibold opacity-75">
                {numberMatch[1]}.
              </span>
              <div className="min-w-0 flex-1">
                {renderInlineTokens(numberMatch[2])}
              </div>
            </div>
          );
        }

        if (!line.trim()) {
          return <div key={index} className="h-1.5" />;
        }

        return <p key={index}>{renderInlineTokens(line)}</p>;
      })}
    </div>
  );
}
