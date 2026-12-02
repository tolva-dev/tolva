export function Panel({ title, items }: { title: string; items: string[] }) {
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
