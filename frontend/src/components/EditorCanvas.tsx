import { useState } from "react";
import { Group, Layer, Rect, Stage, Text } from "react-konva";

const STAGE_WIDTH = 860;
const STAGE_HEIGHT = 560;

/**
 * Phase-2 placeholder: a Konva stage sized like a landscape A4 page, with one
 * draggable text element. The real editor will render the PDF page underneath
 * with pdf.js and bind this element to a spreadsheet column.
 */
export default function EditorCanvas() {
  const [position, setPosition] = useState({ x: 140, y: 160 });

  return (
    <div className="overflow-auto rounded-xl border border-slate-200 bg-slate-200 p-4">
      <Stage width={STAGE_WIDTH} height={STAGE_HEIGHT}>
        <Layer>
          <Rect width={STAGE_WIDTH} height={STAGE_HEIGHT} fill="#ffffff" />
          <Rect
            width={STAGE_WIDTH}
            height={STAGE_HEIGHT}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth={2}
            listening={false}
          />
          <Group
            x={position.x}
            y={position.y}
            draggable
            onDragEnd={(event) => {
              setPosition({ x: event.target.x(), y: event.target.y() });
            }}
          >
            <Rect
              width={260}
              height={54}
              fill="#eff6ff"
              stroke="#2563eb"
              strokeWidth={1.5}
              cornerRadius={6}
            />
            <Text x={14} y={16} text="Recipient Name" fontSize={18} fill="#0f172a" />
          </Group>
        </Layer>
      </Stage>
    </div>
  );
}
