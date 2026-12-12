import { BorderBeam } from "border-beam";

/**
 * The hero intro pill wrapped in an animated border beam.
 * Rendered as an Astro React island (client:load) from Hero.astro.
 */
export default function BeamPill() {
  return (
    <div className="inline-block">
      <BorderBeam size="md" colorVariant="colorful" strength={0.7} theme="light" duration={3.2}>
        <span className="home-pill">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
            <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
          </svg>
          Smart. Simple. Powerful.
        </span>
      </BorderBeam>
    </div>
  );
}
