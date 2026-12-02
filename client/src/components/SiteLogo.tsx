import { useTheme } from "@/contexts/ThemeContext";
import { Link } from "wouter";
import { cn } from "@/lib/utils";

interface SiteLogoProps {
  className?: string;
  href?: string;
  onClick?: () => void;
}

export default function SiteLogo({ className, href, onClick }: SiteLogoProps) {
  const { theme } = useTheme();
  const src = theme === "dark" ? "/logo-site-white.png" : "/logo-site.png";

  const img = (
    <img
      src={src}
      alt="Shadia Hasan - Psicologia & Desenvolvimento Humano"
      width={640}
      height={523}
      className={cn("w-auto transition-opacity duration-200", className)}
    />
  );

  if (href) {
    return (
      <Link href={href} onClick={onClick}>
        {img}
      </Link>
    );
  }

  return img;
}
