<script lang="ts">
  import type { Placement } from '../models';
  export let placements: Placement[] = [];
  export let ascendant: number | null = null;
  export let midheaven: number | null = null;

  const size = 420;
  const center = size / 2;
  const zodiacRadius = 174;
  const outerRadius = 196;
  const planetRadius = 130;
  const colors = ['#2d4c62', '#9c3c2f', '#5d6845', '#77705b'];

  function point(radius: number, longitude: number) {
    const angle = ((longitude - 90) * Math.PI) / 180;
    return `${center + radius * Math.cos(angle)},${center + radius * Math.sin(angle)}`;
  }

  function tickPoint(radius: number, longitude: number) {
    return point(radius, longitude);
  }
</script>

<svg class="chart-wheel" viewBox={`0 0 ${size} ${size}`} role="img" aria-labelledby="wheel-title wheel-description">
  <title id="wheel-title">Natal chart wheel</title>
  <desc id="wheel-description">
    Circular zodiac chart showing calculated placements for the active profile.
  </desc>
  <circle cx={center} cy={center} r={outerRadius} fill="#faf8f1" stroke="#1f2d35" stroke-width="2" />
  {#each Array(12) as _, index}
    {@const longitude = index * 30}
    {@const signIndex = index}
    {@const start = tickPoint(zodiacRadius, longitude)}
    {@const end = tickPoint(outerRadius, longitude)}
    <line
      x1={start.split(',')[0]}
      y1={start.split(',')[1]}
      x2={end.split(',')[0]}
      y2={end.split(',')[1]}
      stroke="#9b988c"
      stroke-width={index % 3 === 0 ? 2 : 1}
    />
    {@const label = tickPoint(186, longitude + 15)}
    <text
      x={label.split(',')[0]}
      y={label.split(',')[1]}
      text-anchor="middle"
      dominant-baseline="central"
      class="sign-label"
    >
      {['AR', 'TA', 'GE', 'CN', 'LE', 'VI', 'LI', 'SC', 'SG', 'CP', 'AQ', 'PI'][signIndex]}
    </text>
  {/each}
  {#if ascendant !== null}
    <line
      x1={point(0, ascendant).split(',')[0]}
      y1={point(0, ascendant).split(',')[1]}
      x2={point(174, ascendant).split(',')[0]}
      y2={point(174, ascendant).split(',')[1]}
      stroke="#9c3c2f"
      stroke-width="2"
    />
  {/if}
  {#if midheaven !== null}
    <line
      x1={point(0, midheaven).split(',')[0]}
      y1={point(0, midheaven).split(',')[1]}
      x2={point(174, midheaven).split(',')[0]}
      y2={point(174, midheaven).split(',')[1]}
      stroke="#2d4c62"
      stroke-width="2"
      stroke-dasharray="5 4"
    />
  {/if}
  {#each placements as placement, index}
    {@const position = point(planetRadius - (index % 3) * 10, placement.longitude)}
    <circle cx={position.split(',')[0]} cy={position.split(',')[1]} r="9" fill={colors[index % colors.length]} />
    <text
      x={position.split(',')[0]}
      y={position.split(',')[1]}
      text-anchor="middle"
      dominant-baseline="central"
      class="planet-mark"
    >
      {placement.name.slice(0, 2)}
    </text>
  {/each}
  <circle cx={center} cy={center} r="88" fill="none" stroke="#9b988c" />
</svg>
