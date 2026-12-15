export function shortName(name: string) {
  const [surname, ...rest] = name.trim().split(/\s+/);
  return [surname, ...rest.map((part) => part[0] + ".")].join(" ");
}
