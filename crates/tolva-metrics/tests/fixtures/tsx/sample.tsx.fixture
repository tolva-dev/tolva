import React from 'react';

type Props = { items: string[]; loading: boolean };

// Renders a list or a placeholder.
export function List({ items, loading }: Props) {
  if (loading) {
    return <p>Loading</p>;
  }
  return (
    <ul>
      {items.map((item) => (
        <li key={item}>{item.length > 10 ? item.slice(0, 10) : item}</li>
      ))}
    </ul>
  );
}

export const Empty = () => <p>Nothing here</p>;
