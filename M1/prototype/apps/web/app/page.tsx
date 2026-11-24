import Link from 'next/link';

export default function Home() {
  return (
    <>
      <h1>MakerLoan</h1>
      <p>Equipment loans for the university makerspace.</p>
      <Link href="/items" className="btn">
        Browse the catalogue
      </Link>
    </>
  );
}
