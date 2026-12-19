"use strict";
CN.adapters["perplexity.ai"] = {
  roots: ["main", '[role="main"]'],
  user: '[data-testid="query"], [data-testid="user-message"], h1[class~="group/query"], div[class~="group/query"]',
  answer: '[data-testid="answer"], .prose',
  newChat: /^\/$/,
  classMarkers: ["group/query", "prose"],
  route: /^\/search\/[\w-]+\/?$/,
  shared: /^\/share\//,
  identity: '[data-testid="user-menu"][data-account-id]',
  virtual: "[data-virtuoso-scroller], [data-virtualized]",
};
