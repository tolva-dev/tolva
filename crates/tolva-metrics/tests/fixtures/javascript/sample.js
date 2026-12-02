// Sample module for the golden tests.

/**
 * Picks a label for a score.
 */
function grade(score, curve) {
  if (score > 90) {
    return 'A';
  } else if (score > 80) {
    return 'B';
  } else {
    return curve ? 'C' : 'D';
  }
}

const sum = (items) => items.reduce((total, item) => total + item, 0);

const describe = function (user) {
  if (user && user.name && user.active) {
    return user.name;
  }
  return user || 'anonymous';
};

class Router {
  route(path, method) {
    switch (method) {
      case 'GET':
        for (const part of path) {
          if (part === '') continue;
        }
        return 'read';
      case 'POST':
        return 'write';
      default:
        return 'unknown';
    }
  }

  async load(url) {
    try {
      const text = `line one
line two`;
      while (url.length > 0 && !text) {
        url = url.slice(1);
      }
      return text;
    } catch {
      return null;
    }
  }
}

function settings({ retries = 3, delay } = {}, label = 'job') {
  const timeout = delay ?? 1000;
  return `${label}: ${retries} after ${timeout}`;
}

export { grade, sum, describe, Router, settings };
