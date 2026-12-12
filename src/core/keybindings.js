const REPEATABLE_ACTIONS = new Set(["focusAddress", "back", "forward"]);

export function handleBrowserShortcut(event, actions = {}) {
  if (!event || typeof event.key !== "string") return false;

  const key = event.key.toLowerCase();
  const modifier = event.ctrlKey || event.metaKey;

  let action = null;
  if (event.altKey && !modifier) {
    if (key === "arrowleft") action = "back";
    else if (key === "arrowright") action = "forward";
  } else if (modifier && !event.altKey) {
    if (key === "l") action = "focusAddress";
    else if (key === "t") action = "newTab";
    else if (key === "w") action = "closeTab";
    else if (key === "r") action = "reload";
  }

  if (!action || typeof actions[action] !== "function") return false;

  event.preventDefault();
  if (!event.repeat || REPEATABLE_ACTIONS.has(action)) actions[action]();
  return true;
}
