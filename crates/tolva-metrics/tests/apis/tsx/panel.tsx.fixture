type Props = { title: string; open?: boolean };

export function Panel({ title, open = false }: Props): JSX.Element {
  return <section hidden={!open}>{title}</section>;
}

const Hidden = (props: Props) => <div>{props.title}</div>;

export default function App(props: Props) {
  const onClick = () => props.title;
  return <Panel {...props} title={onClick()} open={Boolean(Hidden)} />;
}
