import React from "react";
import {
  Heart,
  MessageCircleMore,
  Forward,
  Bookmark,
  Scan
} from "lucide-react";

export interface KonectaActionsProps {
  liked?: boolean;
  saved?: boolean;
  likes?: number;
  comments?: number;
  shares?: number;
  variant?: "light" | "dark";
  onLike?: () => void;
  onComment?: () => void;
  onShare?: () => void;
  onSave?: () => void;
  onFullscreen?: () => void;
  vertical?: boolean;
}

export function KonectaActions({
  liked = false,
  saved = false,
  likes = 0,
  comments = 0,
  shares = 0,
  variant = "light",
  onLike,
  onComment,
  onShare,
  onSave,
  onFullscreen,
  vertical = false
}: KonectaActionsProps) {
  const isDark = variant === "dark";

  const buttonStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    border: "none",
    background: "transparent",
    color: isDark ? "#FFFFFF" : "#263248",
    cursor: "pointer",
    padding: "7px",
    fontSize: 14,
    fontWeight: 600
  };

  const iconSize = 27;

  return (
    <div style={{
      display: "flex",
      flexDirection: vertical ? "column" : "row",
      alignItems: "center",
      justifyContent: vertical ? "center" : "space-between",
      gap: vertical ? 17 : 10,
      width: vertical ? "auto" : "100%"
    }}>

      {/* ADORO */}
      <button style={buttonStyle} onClick={onLike}>
        <Heart
          size={iconSize}
          strokeWidth={2}
          fill={liked ? "currentColor" : "none"}
          color={liked ? "#1877F2" : "currentColor"}
        />
        <span>{likes}</span>
      </button>

      {/* COMENTÁRIOS */}
      <button style={buttonStyle} onClick={onComment}>
        <MessageCircleMore
          size={iconSize}
          strokeWidth={2}
        />
        <span>{comments}</span>
      </button>

      {/* PARTILHAR — ÍCONE OFICIAL */}
      <button style={buttonStyle} onClick={onShare}>
        <Forward
          size={iconSize + 2}
          strokeWidth={2}
        />
        <span>{shares}</span>
      </button>

      {/* GUARDAR */}
      <button style={buttonStyle} onClick={onSave}>
        <Bookmark
          size={iconSize}
          strokeWidth={2}
          fill={saved ? "currentColor" : "none"}
          color={saved ? "#1877F2" : "currentColor"}
        />
      </button>

      {/* ECRÃ INTEIRO */}
      {onFullscreen && (
        <button
          style={buttonStyle}
          onClick={onFullscreen}
          aria-label="Ecrã inteiro"
        >
          <Scan size={iconSize} strokeWidth={2} />
        </button>
      )}
    </div>
  );
}
