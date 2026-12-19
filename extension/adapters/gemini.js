"use strict";
CN.adapters["gemini.google.com"] = {
  roots: ["chat-window-content", "main", '[role="main"]', "chat-window"],
  user: "user-query, user-query-content, .query-text, .query-text-line, .user-message",
  answer: "model-response, .model-response-text, .model-response",
  body: ".query-text, .query-text-line, message-content, .model-response-text",
  newChat: /^\/app\/?$/,
  classMarkers: [
    "query-text",
    "query-text-line",
    "model-response-text",
    "model-response",
    "user-message",
  ],
  route: /^\/app\/[\w-]+\/?$/,
  shared: /^\/share\//,
  identity: "header [data-account-id][aria-label]",
  virtual: "cdk-virtual-scroll-viewport, [data-virtualized]",
};
