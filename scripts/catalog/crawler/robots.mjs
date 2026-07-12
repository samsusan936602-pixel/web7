export function isRobotsAllowed(text, userAgent, pathname) {
  const groups = parseGroups(text);
  const requestedAgent = userAgent.toLowerCase();
  const specific = groups.filter((group) =>
    group.agents.some((agent) => agent !== "*" && requestedAgent.includes(agent)),
  );
  const candidates = specific.length
    ? mostSpecificGroups(specific, requestedAgent)
    : groups.filter((group) => group.agents.includes("*"));

  const matches = candidates
    .flatMap((group) => group.rules)
    .filter((rule) => rule.path && pathname.startsWith(rule.path))
    .sort((left, right) =>
      right.path.length - left.path.length || Number(right.allow) - Number(left.allow),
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
      group.agents.push(value.toLowerCase());
    } else if (group && (field === "allow" || field === "disallow")) {
      rulesStarted = true;
      group.rules.push({ allow: field === "allow", path: value });
    }
  }

  return groups;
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
