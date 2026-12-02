//! Sample module for the golden tests.

/// Picks a label for a score.
pub fn grade(score: u32, curve: bool) -> &'static str {
    if score > 90 {
        "A"
    } else if score > 80 {
        "B"
    } else if curve {
        "C"
    } else {
        "D"
    }
}

pub struct Store {
    items: Vec<(String, u32)>,
}

impl Store {
    pub fn find(&self, key: &str) -> Option<u32> {
        for (name, value) in &self.items {
            if name == key && *value > 0 {
                return Some(*value);
            }
        }
        None
    }

    /* Classifies a value. */
    pub fn kind(&self, value: Option<u32>) -> &'static str {
        match value {
            Some(0) => "zero",
            Some(n) if n > 100 => "large",
            Some(_) => "small",
            None => "none",
        }
    }
}

pub fn evens(values: &[u32]) -> Vec<u32> {
    values.iter().copied().filter(|v| v % 2 == 0 || *v == 1).collect()
}

pub fn drain(mut count: u32) -> u32 {
    let mut steps = 0;
    while count > 0 {
        count -= 1;
        steps += 1;
    }
    loop {
        if steps > 3 {
            break;
        }
        steps += 1;
    }
    steps
}
