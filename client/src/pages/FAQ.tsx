import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardContent } from "@/components/ui/card";
import { HelpCircle, MessageCircle } from "lucide-react";
import { Link } from "wouter";
import PublicHeader from "@/components/PublicHeader";
import { SEOHead } from "@/components/SEOHead";
import { JsonLd } from "@/components/JsonLd";
import { getSEOMetaTags } from "@/lib/seo-meta-tags";
import { faqSchema } from "@/lib/jsonld";
import { trackWhatsApp } from "@/components/Analytics";
import { FAQS_SITE } from "../../../shared/faqSite";

export default function FAQ() {
  const faqs = FAQS_SITE;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <SEOHead {...getSEOMetaTags("/faq")} />
      <JsonLd dados={faqSchema(faqs.flatMap((g) => g.questions))} />
      <PublicHeader
        items={[
          { label: "Programas", href: "/courses" },
          { label: "Sobre", href: "/about" },
          { label: "Contato", href: "/contact" },
          { label: "Comunidade", href: "/community/explore", match: "prefix" },
        ]}
      />

      {/* Hero */}
      <section className="bg-gradient-to-br from-primary/10 via-purple-500/5 to-background py-16 md:py-20">
        <div className="container text-center">
          <div className="inline-flex items-center justify-center h-16 w-16 rounded-full bg-primary/10 mb-6">
            <HelpCircle className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold mb-6">Perguntas Frequentes</h1>
          <p className="text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto">
            Encontre respostas para as dúvidas mais comuns sobre nossos programas, planos e tecnologia VR.
          </p>
        </div>
      </section>

      {/* FAQs */}
      <section className="container py-20">
        <div className="max-w-4xl mx-auto space-y-12">
          {faqs.map((category, idx) => (
            <div key={idx}>
              <h2 className="text-2xl font-bold mb-6">{category.category}</h2>
              <Accordion type="single" collapsible className="space-y-4">
                {category.questions.map((faq, qIdx) => (
                  <AccordionItem 
                    key={qIdx} 
                    value={`${idx}-${qIdx}`}
                    className="border rounded-lg px-6 bg-card"
                  >
                    <AccordionTrigger className="text-left hover:no-underline">
                      <span className="font-semibold">{faq.q}</span>
                    </AccordionTrigger>
                    <AccordionContent className="text-muted-foreground">
                      {faq.a}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="bg-muted/30 py-20">
        <div className="container">
          <Card className="max-w-3xl mx-auto text-center">
            <CardContent className="pt-12 pb-12">
              <MessageCircle className="h-12 w-12 text-primary mx-auto mb-6" />
              <h2 className="text-3xl font-bold mb-4">Ainda tem dúvidas?</h2>
              <p className="text-lg text-muted-foreground mb-8">
                Nossa equipe está pronta para ajudar você. Entre em contato através do WhatsApp ou email.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Button
                  size="lg"
                  onClick={() => { trackWhatsApp("faq"); window.open("https://wa.me/5547991665536", "_blank"); }}
                >
                  <MessageCircle className="h-5 w-5 mr-2" />
                  WhatsApp
                </Button>
                <Link href="/contact">
                  <Button size="lg" variant="outline">
                    Página de Contato
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t bg-card py-12 mt-auto">
        <div className="container text-center text-sm text-muted-foreground">
          <p>© 2026 Shadia Hasan. Todos os direitos reservados.</p>
          <div className="flex justify-center gap-6 mt-4">
            <Link href="/contact">
              <a className="hover:text-primary transition-colors">Contato</a>
            </Link>
            <Link href="/faq">
              <a className="hover:text-primary transition-colors">FAQ</a>
            </Link>
            <Link href="/about">
              <a className="hover:text-primary transition-colors">Sobre</a>
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
