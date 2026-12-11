"use client";

import { QRCodeSVG } from "qrcode.react";

export function Qr({ value, size = 168 }: { value: string; size?: number }) {
  return (
    <div className="inline-block bg-ink p-3">
      <QRCodeSVG
        value={value}
        size={size}
        level="M"
        bgColor="#e9e6de"
        fgColor="#0f0f0e"
      />
    </div>
  );
}
