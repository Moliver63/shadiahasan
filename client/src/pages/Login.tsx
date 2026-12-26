import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, Mail, CheckCircle2 } from "lucide-react";
import { trackGA4 } from "@/components/Analytics";
import { SEOHead } from "@/components/SEOHead";


/** Só caminho interno ("/lesson/12"); qualquer outra coisa é ignorada. */
function destinoDaUrl(): string | null {
  const next = new URLSearchParams(window.location.search).get("next") || "";
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || next.length > 300) return null;
  return next;
}

/** Navegador embutido do Facebook/Instagram: lá o Google bloqueia o login. */
function navegadorDoApp(): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram/i.test(navigator.userAgent || "");
}

export default function Login() {
  const [, setLocation] = useLocation();
  const [destino] = useState(destinoDaUrl);
  const [noApp] = useState(navegadorDoApp);
  const [linkAberto, setLinkAberto] = useState(false);
  const [emailLink, setEmailLink] = useState("");
  const [linkEstado, setLinkEstado] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [enviandoLink, setEnviandoLink] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(null);

  // Detect OAuth errors from URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const error = params.get('error');
    
    if (error) {
      const errorMessages: Record<string, string> = {
        'google_auth_failed': 'Falha na autenticação com Google. Tente novamente.',
        'google_access_denied': 'Acesso negado. Você cancelou o login com Google.',
        'passport_error': 'Erro no processo de autenticação. Tente novamente.',
        'no_user': 'Não foi possível criar sua conta. Entre em contato com o suporte.',
        'auth_error': 'Erro ao processar autenticação. Tente novamente.',
        'link_invalido': 'Este link de acesso já foi usado ou venceu. Peça um novo em "Entrar sem senha".',
      };
      
      setOauthError(errorMessages[error] || 'Erro desconhecido. Tente novamente.');
      
      // Clear error from URL after 5 seconds
      if (error === 'link_invalido') setLinkAberto(true);
      setTimeout(() => {
        window.history.replaceState({}, '', destino ? `/login?next=${encodeURIComponent(destino)}` : '/login');
        setOauthError(null);
      }, 8000);
    }
  }, []);

  // FIX: admin/superadmin -> /admin, regular users -> /courses
  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: (data) => {
      const role = data?.user?.role;
      trackGA4("login", { method: "email" });
      if (destino) {
        window.location.href = destino;
      } else if (role === "admin" || role === "superadmin") {
        window.location.href = "/admin";
      } else {
        window.location.href = "/minha-area";
      }
    },
    onError: (error) => {
      alert(error.message);
      setIsLoading(false);
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    loginMutation.mutate({ email, password });
  };

  const handleGoogleLogin = () => {
    window.location.href = destino ? `/api/auth/google?next=${encodeURIComponent(destino)}` : '/api/auth/google';
  };

  const pedirLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviandoLink(true);
    setLinkEstado(null);
    try {
      const r = await fetch('/api/auth/enviar-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailLink, next: destino || '/minha-area' }),
      });
      const dados = await r.json().catch(() => ({}));
      setLinkEstado({ tipo: r.ok ? 'ok' : 'erro', texto: dados.mensagem || (r.ok ? 'Link enviado.' : 'Não foi possível enviar agora.') });
    } catch {
      setLinkEstado({ tipo: 'erro', texto: 'Sem conexão. Tente de novo.' });
    } finally {
      setEnviandoLink(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-purple-100 via-pink-50 to-white px-4 py-8 text-gray-900">
      <SEOHead title="Entrar" description="Acesse sua conta para continuar seus cursos com a psicóloga Shadia Hasan." noindex />
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <Link href="/">
            <img
              src="/logo-site.png"
              alt="Shadia Hasan - Psicologia & Desenvolvimento Humano"
              width={640}
              height={523}
              className="h-[clamp(4rem,3rem+5vw,7rem)] w-auto mx-auto mb-4 cursor-pointer hover:opacity-90 transition"
            />
          </Link>
          <h1 className="text-3xl font-bold bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">
            Bem-vindo de Volta
          </h1>
          <p className="text-gray-600 mt-2">
            Continue sua jornada de transformação interior
          </p>
        </div>

        {/* Login Card */}
        <div className="bg-white rounded-2xl shadow-xl p-6 sm:p-8 border border-purple-200">
          {/* OAuth Error Alert */}
          {oauthError && (
            <Alert variant="destructive" className="mb-6">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{oauthError}</AlertDescription>
            </Alert>
          )}
          {noApp && (
            <Alert className="mb-4 border-amber-300 bg-amber-50 text-amber-900">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                Você está no navegador do Facebook ou Instagram, onde o Google não deixa entrar. Use{" "}
                <strong>Entrar sem senha</strong> logo abaixo: mandamos um link para o seu e-mail.
              </AlertDescription>
            </Alert>
          )}

          {/* Entrar sem senha: link de uso único no e-mail */}
          <div className="mb-6 rounded-xl border border-purple-200 bg-purple-50 p-4">
            {!linkAberto ? (
              <Button type="button" variant="outline" className="h-12 w-full border-2 border-purple-500 bg-white text-base font-semibold text-purple-700 hover:bg-purple-100 hover:text-purple-800 dark:border-purple-500 dark:bg-white dark:hover:bg-purple-100" onClick={() => setLinkAberto(true)}>
                <Mail className="mr-2 h-5 w-5" /> Entrar sem senha (link no e-mail)
              </Button>
            ) : linkEstado?.tipo === "ok" ? (
              <div className="flex items-start gap-3 text-sm">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />
                <p className="text-gray-800">{linkEstado.texto}</p>
              </div>
            ) : (
              <form onSubmit={pedirLink} className="space-y-3">
                <label htmlFor="email-link" className="block text-sm font-medium text-gray-700">
                  Seu e-mail
                </label>
                <Input
                  id="email-link"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="seu@email.com"
                  value={emailLink}
                  onChange={(e) => setEmailLink(e.target.value)}
                  required
                  className="h-12 border-gray-300 bg-white text-base text-gray-900 placeholder:text-gray-400 dark:bg-white"
                />
                {linkEstado?.tipo === "erro" && <p className="text-sm text-red-600">{linkEstado.texto}</p>}
                <Button type="submit" className="h-12 w-full bg-purple-600 text-base font-semibold text-white hover:bg-purple-700" disabled={enviandoLink}>
                  {enviandoLink ? "Enviando..." : "Receber link de acesso"}
                </Button>
              </form>
            )}
          </div>

          {/* OAuth Buttons */}
          <div className="space-y-3 mb-6">
            <Button
              type="button"
              variant="outline"
              className="h-12 w-full border-2 border-gray-300 bg-white text-base font-semibold text-gray-800 shadow-sm hover:bg-gray-50 hover:text-gray-900 dark:border-gray-300 dark:bg-white dark:hover:bg-gray-50"
              onClick={handleGoogleLogin}
            >
              <svg className="mr-2 h-5 w-5" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              Continuar com Google
            </Button>
          </div>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-gray-300" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-3 font-medium text-gray-600">
                Ou entre com e-mail e senha
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email Input */}
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-gray-800 mb-2">
                Email
              </label>
              <Input
                id="email"
                type="email"
                placeholder="seu@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="h-12 w-full border-gray-300 bg-white text-base text-gray-900 placeholder:text-gray-400 dark:bg-white focus-visible:border-purple-500 focus-visible:ring-purple-200"
              />
            </div>

            {/* Password Input */}
            <div>
              <label htmlFor="password" className="block text-sm font-semibold text-gray-800 mb-2">
                Senha
              </label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="h-12 w-full border-gray-300 bg-white text-base text-gray-900 placeholder:text-gray-400 dark:bg-white focus-visible:border-purple-500 focus-visible:ring-purple-200"
              />
            </div>

            {/* Forgot Password Link */}
            <div className="text-right">
              <Link href="/forgot-password" className="alvo-toque text-sm font-medium text-purple-700 hover:underline">
                Esqueceu sua senha?
              </Link>
            </div>

            {/* Submit Button */}
            <Button
              type="submit"
              disabled={isLoading || loginMutation.isPending}
              className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 h-12 text-base text-white font-semibold shadow-md"
            >
              {isLoading || loginMutation.isPending ? "Entrando..." : "Entrar"}
            </Button>

            {/* Divider */}
            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-300"></div>
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-4 bg-white text-gray-500">
                  Acesso rápido e seguro
                </span>
              </div>
            </div>

            {/* Info */}
            <div className="text-center text-sm text-gray-600">
              <p>
                Ao continuar, você concorda com nossos{" "}
                <Link href="/terms">
                  <a className="font-medium text-purple-700 hover:underline">Termos de Uso</a>
                </Link>{" "}
                e{" "}
                <Link href="/privacy">
                  <a className="font-medium text-purple-700 hover:underline">Política de Privacidade</a>
                </Link>
              </p>
            </div>
          </form>
        </div>

        {/* Footer */}
        <div className="text-center mt-6 text-sm text-gray-700">
          <p>
            Primeira vez aqui?{" "}
            <Link href="/signup" className="alvo-toque text-purple-700 font-semibold hover:underline">
              Criar conta gratuita
            </Link>
          </p>
        </div>

        {/* Back to Home */}
        <div className="text-center mt-4">
          <Link href="/" className="alvo-toque text-sm text-gray-600 hover:text-purple-700 transition">
              ← Voltar para o site
            </Link>
        </div>
      </div>
    </div>
  );
}
