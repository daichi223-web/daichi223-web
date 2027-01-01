/**
 * 賜り物の絵（lib/tamawari）。絵（public/tamawari/<id>.webp）が無い・読めないときは、物の1字を丸に入れて出す。
 */
import { useState } from "react";
import { tamawariImage, tamawariItem, type TamawariId } from "@/lib/tamawari";

export function TamawariPicture({ id, size }: { id: TamawariId; size: number }) {
  const [broken, setBroken] = useState(false);
  const item = tamawariItem(id);
  const src = tamawariImage(id);
  if (broken || !src) {
    return (
      <span
        aria-hidden
        className="inline-flex items-center justify-center rounded-full font-black text-rw-paper"
        style={{
          width: size,
          height: size,
          fontSize: size * 0.45,
          background: "radial-gradient(circle at 35% 30%, #d9b45a, #8a6a1f)",
          fontFamily: '"Noto Serif JP", serif',
        }}
      >
        {item.mark}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      draggable={false}
      onError={() => setBroken(true)}
      style={{ width: size, height: size, objectFit: "contain" }}
    />
  );
}
