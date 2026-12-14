"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("md-body", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children: kids, ...rest }) => (
            <a href={href} target="_blank" rel="noreferrer noopener" {...rest}>
              {kids}
            </a>
          ),
          img: ({ src, alt, ...rest }) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={typeof src === "string" ? src : ""} alt={alt ?? ""} loading="lazy" {...rest} />
          ),
          input: (props) => <input {...props} disabled readOnly />,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
