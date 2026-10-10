import { Header } from "@/components/marketing/header";
import { Footer } from "@/components/marketing/footer";
import "./marketing.css";

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="marketing-site">
      <Header />
      {children}
      <Footer />
    </div>
  );
}
