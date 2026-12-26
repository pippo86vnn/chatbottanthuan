import React from 'react';
import Markdown, { Components } from 'react-markdown';

const components: Components = {
  a: ({ node, ...props }) => (
    <a {...props} target="_blank" rel="noopener noreferrer" className="text-admin-700 hover:text-admin-800 underline underline-offset-4 font-medium wrap-anywhere" />
  ),
  p: ({ node, ...props }) => <p {...props} className="mb-2.5 last:mb-0" />,
  ul: ({ node, ...props }) => <ul {...props} className="list-disc pl-5 mb-2.5 last:mb-0 space-y-1.5" />,
  ol: ({ node, ...props }) => <ol {...props} className="list-decimal pl-5 mb-2.5 last:mb-0 space-y-1.5" />,
  hr: ({ node, ...props }) => <hr {...props} className="my-3 border-line" />,
};

/** Câu trả lời của trợ lý (viết bằng Markdown), dùng chung cho khung chat và trang Nhật ký. */
export const AnswerText: React.FC<{ text: string }> = ({ text }) => <Markdown components={components}>{text}</Markdown>;
