import { useState } from "react";
import { Group, Layer, Rect, Stage, Text, Circle } from "react-konva";

const STAGE_WIDTH = 842;
const STAGE_HEIGHT = 595;

interface Element {
  id: string;
  type: "text" | "certId" | "qr";
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
}

const initialElements: Element[] = [
  {
    id: "elem-1",
    type: "text",
    x: 100,
    y: 120,
    width: 300,
    height: 60,
    label: "Recipient Name",
  },
  {
    id: "elem-2",
    type: "certId",
    x: 100,
    y: 220,
    width: 200,
    height: 40,
    label: "CERT-0001",
  },
  {
    id: "elem-3",
    type: "qr",
    x: 600,
    y: 400,
    width: 120,
    height: 120,
    label: "QR Code",
  },
];

export default function EditorCanvas() {
  const [elements, setElements] = useState<Element[]>(initialElements);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const handleDragEnd = (id: string, x: number, y: number) => {
    setElements((prev) =>
      prev.map((el) => (el.id === id ? { ...el, x, y } : el)),
    );
  };

  return (
    <div className="rounded-lg bg-white shadow-sm">
      <Stage width={STAGE_WIDTH} height={STAGE_HEIGHT}>
        <Layer>
          <Rect width={STAGE_WIDTH} height={STAGE_HEIGHT} fill="#ffffff" />
          <Rect
            width={STAGE_WIDTH}
            height={STAGE_HEIGHT}
            stroke="#e2e8f0"
            strokeWidth={2}
            listening={false}
          />

          {Array.from({ length: Math.floor(STAGE_WIDTH / 50) }).map((_, i) => (
            <Rect
              key={"v-" + i}
              x={(i + 1) * 50}
              y={0}
              width={1}
              height={STAGE_HEIGHT}
              fill="#f1f5f9"
              listening={false}
            />
          ))}
          {Array.from({ length: Math.floor(STAGE_HEIGHT / 50) }).map((_, i) => (
            <Rect
              key={"h-" + i}
              x={0}
              y={(i + 1) * 50}
              width={STAGE_WIDTH}
              height={1}
              fill="#f1f5f9"
              listening={false}
            />
          ))}

          {elements.map((element) => {
            const isSelected = element.id === selectedId;
            return (
              <Group
                key={element.id}
                x={element.x}
                y={element.y}
                draggable
                onClick={() => setSelectedId(element.id)}
                onTap={() => setSelectedId(element.id)}
                onDragEnd={(e) => {
                  handleDragEnd(element.id, e.target.x(), e.target.y());
                }}
              >
                <Rect
                  width={element.width}
                  height={element.height}
                  fill={isSelected ? "#eff6ff" : "#f8fafc"}
                  stroke={isSelected ? "#0ea5e9" : "#cbd5e1"}
                  strokeWidth={isSelected ? 2 : 1}
                  cornerRadius={4}
                />

                {element.type === "text" && (
                  <Text
                    x={12}
                    y={12}
                    text={element.label}
                    fontSize={16}
                    fontStyle="bold"
                    fill="#0f172a"
                    width={element.width - 24}
                  />
                )}
                {element.type === "certId" && (
                  <Text
                    x={12}
                    y={12}
                    text={element.label}
                    fontSize={14}
                    fontFamily="monospace"
                    fill="#64748b"
                    width={element.width - 24}
                  />
                )}
                {element.type === "qr" && (
                  <>
                    <Rect
                      x={20}
                      y={20}
                      width={element.width - 40}
                      height={element.height - 40}
                      fill="#ffffff"
                      stroke="#cbd5e1"
                      strokeWidth={1}
                    />
                    {Array.from({ length: 5 }).map((_, row) =>
                      Array.from({ length: 5 }).map((_, col) => (
                        <Rect
                          key={"qr-" + row + "-" + col}
                          x={25 + col * ((element.width - 50) / 5)}
                          y={25 + row * ((element.height - 50) / 5)}
                          width={(element.width - 50) / 6}
                          height={(element.height - 50) / 6}
                          fill={(row + col) % 2 === 0 ? "#0f172a" : "#ffffff"}
                        />
                      )),
                    )}
                  </>
                )}

                {isSelected && (
                  <>
                    <Circle x={0} y={0} radius={4} fill="#0ea5e9" stroke="#ffffff" strokeWidth={2} />
                    <Circle x={element.width} y={0} radius={4} fill="#0ea5e9" stroke="#ffffff" strokeWidth={2} />
                    <Circle x={0} y={element.height} radius={4} fill="#0ea5e9" stroke="#ffffff" strokeWidth={2} />
                    <Circle x={element.width} y={element.height} radius={4} fill="#0ea5e9" stroke="#ffffff" strokeWidth={2} />
                  </>
                )}
              </Group>
            );
          })}
        </Layer>
      </Stage>
    </div>
  );
}
