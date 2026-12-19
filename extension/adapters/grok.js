"use strict";
CN.adapters["grok.com"] = {
  roots: ["main", '[role="main"]'],
  user: '.message-bubble.bg-surface-l1, .user-message, [data-testid="user-message"], .message-user',
  answer:
    '[data-testid="assistant-message"], .message-bubble:not(.bg-surface-l1), .assistant-message',
  newChat: /^\/$/,
  classMarkers: [
    "message-bubble",
    "bg-surface-l1",
    "user-message",
    "message-user",
    "assistant-message",
  ],
  route: /^\/c\/[\w-]+\/?$/,
  shared: /^\/share\//,
  identity: '[data-testid="profile-menu"][data-account-id]',
  virtual: "[data-virtuoso-scroller], [data-virtualized]",
};
