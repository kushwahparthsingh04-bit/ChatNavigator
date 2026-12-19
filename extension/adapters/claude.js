"use strict";
CN.adapters["claude.ai"] = {
  roots: ['[data-testid="conversation-turn-list"]', "main", '[role="main"]'],
  user: '[data-testid="user-message"], .human-message, .font-user-message',
  answer:
    '[data-testid="ai-message"], [data-testid="assistant-message"], .font-claude-response, .font-claude-response-body',
  newChat: /^\/new\/?$/,
  classMarkers: [
    "font-user-message",
    "human-message",
    "font-claude-response",
    "font-claude-response-body",
  ],
  route: /^\/chat\/[\w-]+\/?$/,
  shared: /^\/share\//,
  identity: '[data-testid="account-menu"][data-account-id]',
  virtual: "[data-virtuoso-scroller], [data-virtualized]",
};
