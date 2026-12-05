export const SAMPLES = [
  { name: 'Authentication and Token Validation', lang: 'typescript', code: `function validateToken(token: string) {
  if (!token) return false;
  return token.length > 10;
}

function login(user: string, token: string) {
  if (validateToken(token)) {
    return "welcome " + user;
  } else {
    return "denied";
  }
}` },
  { name: 'E-commerce Checkout Flow', lang: 'mermaid', code: `flowchart TD
  A([Start]) --> B[View cart]
  B --> C{In stock?}
  C -->|yes| D[Take payment]
  C -->|no| B
  D --> E{Paid?}
  E -->|yes| F([Order placed])
  E -->|no| D` },
  { name: 'Recursive Search Algorithm', lang: 'javascript', code: `function search(items, target, low, high) {
  if (low > high) return -1;
  const mid = Math.floor((low + high) / 2);
  if (items[mid] === target) return mid;
  if (items[mid] < target) return search(items, target, mid + 1, high);
  return search(items, target, low, mid - 1);
}` },
  { name: 'User Registration and Validation', lang: 'javascript', code: `function isValid(email) {
  return email.includes("@");
}

function register(users, email) {
  if (!isValid(email)) return "invalid";
  for (const user of users) {
    if (user === email) return "exists";
  }
  users.push(email);
  return "created";
}` },
] as const;