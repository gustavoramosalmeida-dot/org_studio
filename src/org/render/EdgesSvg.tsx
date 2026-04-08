import type { NodePosition } from "../layout/computeLayout.js";
import { NODE_W, NODE_H } from "../layout/computeLayout.js";

export type EdgesSvgProps = {
  positions: Map<string, NodePosition>;
  edges: Array<[string, string]>;
  width: number;
  height: number;
};

/**
 * Linhas parent → child: bottom-center do pai ao top-center do filho.
 * Curva cubic bezier leve.
 */
export function EdgesSvg({ positions, edges, width, height }: EdgesSvgProps) {
  return (
    <svg
      className="absolute inset-0 pointer-events-none"
      width={width}
      height={height}
      style={{ left: 0, top: 0 }}
    >
      <g stroke="rgb(203,213,225)" strokeWidth={1.5} fill="none">
        {edges.map(([sourceId, targetId]) => {
          const src = positions.get(sourceId);
          const tgt = positions.get(targetId);
          if (!src || !tgt) return null;
          const x1 = src.x + NODE_W / 2;
          const y1 = src.y + NODE_H;
          const x2 = tgt.x + NODE_W / 2;
          const y2 = tgt.y;
          const dy = y2 - y1;
          const cpy1 = y1 + dy * 0.5;
          const cpy2 = y2 - dy * 0.5;
          const d = `M ${x1} ${y1} C ${x1} ${cpy1} ${x2} ${cpy2} ${x2} ${y2}`;
          return <path key={`${sourceId}->${targetId}`} d={d} />;
        })}
      </g>
    </svg>
  );
}
