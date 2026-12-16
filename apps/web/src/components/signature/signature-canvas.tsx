"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, type PointerEvent as ReactPointerEvent } from "react";

import { Button } from "@/components/ui/button";

export type SignatureCanvasHandle = {
  hasInk: () => boolean;
  toPngFile: () => Promise<File | null>;
};

export const SignatureCanvas = forwardRef<SignatureCanvasHandle, { id?: string }>(function SignatureCanvas(
  { id = "signature-canvas" },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inkRef = useRef(false);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const prepareAttempts = useRef(0);

  const prepare = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cssWidth = canvas.clientWidth;
    if (cssWidth === 0) {
      if (prepareAttempts.current > 30) return;
      prepareAttempts.current += 1;
      requestAnimationFrame(() => prepare());
      return;
    }
    prepareAttempts.current = 0;
    const cssHeight = 160;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(cssWidth * dpr);
    canvas.height = Math.floor(cssHeight * dpr);
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.lineWidth = 2.25;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#111827";
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.restore();
    inkRef.current = false;
    lastPointRef.current = null;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.style.width = "100%";
    canvas.style.height = "160px";
    prepare();
  }, [prepare]);

  useImperativeHandle(ref, () => ({
    hasInk: () => inkRef.current,
    toPngFile: () =>
      new Promise((resolve) => {
        const canvas = canvasRef.current;
        if (!canvas || !inkRef.current) {
          resolve(null);
          return;
        }
        canvas.toBlob((blob) => {
          resolve(blob ? new File([blob], "signature.png", { type: "image/png" }) : null);
        }, "image/png");
      }),
  }));

  function point(event: ReactPointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function start(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!event.currentTarget.getContext("2d")) return;
    drawingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    lastPointRef.current = point(event);
  }

  function move(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current || !lastPointRef.current) return;
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    const next = point(event);
    context.beginPath();
    context.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    context.lineTo(next.x, next.y);
    context.stroke();
    lastPointRef.current = next;
    inkRef.current = true;
  }

  function end() {
    drawingRef.current = false;
    lastPointRef.current = null;
  }

  function clear() {
    prepare();
  }

  return (
    <div className="space-y-2">
      <canvas
        aria-label="Draw your signature"
        className="w-full touch-none rounded-lg border border-input bg-white"
        id={id}
        onPointerCancel={end}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        ref={canvasRef}
      />
      <Button onClick={clear} type="button" variant="outline">
        Clear signature
      </Button>
    </div>
  );
});
