export function isRobotsAllowed(text, userAgent, pathname) {
  const groups = parseGroups(text);
  const requestedAgent = userAgent.toLowerCase();
  const specific = groups.filter((group) =>
    group.agents.some((agent) => agent && agent !== "*" && requestedAgent.includes(agent)),
  );
  const candidates = specific.length
    ? mostSpecificGroups(specific, requestedAgent)
    : groups.filter((group) => group.agents.includes("*"));

  const matches = candidates
    .flatMap((group) => group.rules)
    .filter((rule) => rule.path && ruleMatches(rule.path, pathname))
    .sort((left, right) =>
      ruleSpecificity(right.path) - ruleSpecificity(left.path)
        || Number(right.allow) - Number(left.allow),
    );

  return matches[0]?.allow ?? true;
}

function parseGroups(text) {
  const groups = [];
  let group;
  let rulesStarted = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    const separator = line.indexOf(":");
    if (separator < 0) continue;
    const field = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (field === "user-agent") {
      if (!group || rulesStarted) {
        group = { agents: [], rules: [] };
        groups.push(group);
        rulesStarted = false;
      }
      if (value) group.agents.push(value.toLowerCase());
    } else if (group && (field === "allow" || field === "disallow")) {
      rulesStarted = true;
      group.rules.push({ allow: field === "allow", path: value });
    }
  }

  return groups;
}

function ruleSpecificity(pattern) {
  const withoutTerminalAnchor = pattern.endsWith("$") ? pattern.slice(0, -1) : pattern;
  return withoutTerminalAnchor.replaceAll("*", "").length;
}

function ruleMatches(pattern, pathname) {
  const terminal = pattern.endsWith("$");
  const body = terminal ? pattern.slice(0, -1) : pattern;
  let patternIndex = 0;
  let pathIndex = 0;
  let wildcardIndex = -1;
  let wildcardPathIndex = 0;

  while (pathIndex < pathname.length) {
    if (patternIndex === body.length) return !terminal;
    if (body[patternIndex] === pathname[pathIndex]) {
      patternIndex += 1;
      pathIndex += 1;
    } else if (body[patternIndex] === "*") {
      wildcardIndex = patternIndex;
      wildcardPathIndex = pathIndex;
      patternIndex += 1;
    } else if (wildcardIndex >= 0) {
      patternIndex = wildcardIndex + 1;
      wildcardPathIndex += 1;
      pathIndex = wildcardPathIndex;
    } else {
      return false;
    }
  }

  while (body[patternIndex] === "*") patternIndex += 1;
  return patternIndex === body.length;
}

function mostSpecificGroups(groups, requestedAgent) {
  const specificity = Math.max(...groups.flatMap((group) =>
    group.agents
      .filter((agent) => agent !== "*" && requestedAgent.includes(agent))
      .map((agent) => agent.length),
  ));
  return groups.filter((group) => group.agents.some((agent) =>
    agent !== "*" && agent.length === specificity && requestedAgent.includes(agent),
  ));
}
