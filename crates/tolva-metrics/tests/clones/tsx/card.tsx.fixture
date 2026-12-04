interface Props {
  title: string;
  items: string[];
}

export function Card({ title, items }: Props) {
  return (
    <section className="card">
      <h2 className="card-title">{title}</h2>
      <ul className="card-items">
        {items.map((item) => (
          <li key={item} className="card-item">
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}
