"use strict";
CN.adapters["chatgpt.com"] = {
  roots: [".thread-scroll-container", "main", '[role="main"]'],
  user: '[data-message-author-role="user"], [data-user-message-bubble], [data-unit-key$=":user"]',
  answer:
    '[data-message-author-role="assistant"], [data-markdown-text-style="assistant-message"], [data-unit-key$=":assistant"]',
  body: '[data-user-message-bubble], .whitespace-pre-wrap, .markdown, [data-markdown-text-style="assistant-message"]',
  newChat: /^\/$|^\/g\/[^/]+\/?$/,
  classMarkers: ["whitespace-pre-wrap", "markdown"],
  route: /^\/(?:g\/[^/]+\/)?c\/[\w-]+\/?$/,
  shared: /^\/share\//,
  identity:
    '[data-testid="profile-button"][data-account-id], [data-testid="user-menu"][data-account-id]',
  virtual: "[data-turn-key], [data-virtualized]",
};
