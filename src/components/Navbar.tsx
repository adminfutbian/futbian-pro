// src/components/Navbar.tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { descargarArchivoAuditoria } from "@/lib/auditLogger";
import {
  Menu,
  X,
  ChevronDown,
  LogOut,
  LogIn,
  Radio,
  Download,
  BookOpen,
  Settings,
} from "lucide-react";

export default function Navbar() {
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [rol, setRol] = useState<string>("hincha");
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [gestionAbierta, setGestionAbierta] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const docSnap = await getDoc(doc(db, "users", currentUser.uid));
          if (docSnap.exists()) {
            setRol(docSnap.data().rol || "hincha");
          }
        } catch (e) {
          console.error("Error al obtener rol:", e);
        }
      } else {
        setRol("hincha");
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setGestionAbierta(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const esAdminGeneral = rol === "admingeneral" || rol === "admin";
  const esAdminAsociacion = rol === "adminasociacion";
  const esDelegado = rol === "delegado";
  const esArbitro = rol === "arbitro";
  const esTurno = rol === "turno";
  const esMultimedia = rol === "multimedia";

  const tieneGestion =
    esDelegado ||
    esTurno ||
    esArbitro ||
    esMultimedia ||
    esAdminAsociacion ||
    esAdminGeneral;

  const cerrarTodo = () => {
    setMenuAbierto(false);
    setGestionAbierta(false);
  };

  const linkClass = (href: string) =>
    `px-3 py-2 rounded-lg text-sm font-medium transition whitespace-nowrap ${
      pathname === href
        ? "bg-blue-900 text-white"
        : "text-slate-300 hover:text-white hover:bg-slate-800/80"
    }`;

  return (
    <header className="bg-[#0b1221] border-b border-slate-800 text-white sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex justify-between items-center gap-4">
        {/* Marca y Perfil */}
        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            href="/"
            onClick={cerrarTodo}
            className="font-bold text-lg sm:text-xl tracking-tight text-white whitespace-nowrap"
          >
            Futbian<span className="text-blue-400">.pro</span>
          </Link>
          <span className="bg-slate-900 text-slate-300 border border-slate-700 px-2 py-0.5 rounded text-xs font-medium capitalize whitespace-nowrap shrink-0">
            {rol}
          </span>
        </div>

        {/* Móvil */}
        <div className="flex items-center gap-2 xl:hidden shrink-0">
          <Link
            href="/en-vivo"
            onClick={cerrarTodo}
            className="text-red-400 bg-red-950/60 border border-red-900 px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5" />
            En Vivo
          </Link>
          <button
            type="button"
            onClick={() => setMenuAbierto(!menuAbierto)}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 border border-slate-700"
            aria-label="Abrir menú"
          >
            {menuAbierto ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Desktop */}
        <nav className="hidden xl:flex items-center gap-1">
          <Link href="/" className={linkClass("/")}>
            Inicio
          </Link>
          <Link href="/tablas" className={linkClass("/tablas")}>
            Posiciones
          </Link>
          <Link href="/goleadores" className={linkClass("/goleadores")}>
            Goleadores
          </Link>
          <Link href="/fixture" className={linkClass("/fixture")}>
            Fixture
          </Link>
          <Link href="/hazte-fan" className={linkClass("/hazte-fan")}>
            Hazte Fan
          </Link>
          {/*<Link href="/ia-deportiva" className={linkClass("/ia-deportiva")}>
            Noticias IA
          </Link>*/}

          <Link
            href="/en-vivo"
            className={`px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 transition whitespace-nowrap ${
              pathname === "/en-vivo"
                ? "bg-red-600 text-white"
                : "text-red-400 hover:bg-red-950/50"
            }`}
          >
            <Radio className="w-4 h-4" />
            En Vivo
          </Link>

          {/*<Link href="/manual" className={`${linkClass("/manual")} flex items-center gap-1.5`}>
            <BookOpen className="w-4 h-4" />
            Manual
          </Link>*/}

          {tieneGestion && (
            <div className="relative ml-1" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setGestionAbierta(!gestionAbierta)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-medium text-sm border transition whitespace-nowrap ${
                  gestionAbierta
                    ? "bg-blue-900 text-white border-blue-700"
                    : "bg-slate-900 text-slate-200 border-slate-700 hover:bg-slate-800"
                }`}
              >
                <Settings className="w-4 h-4" />
                Gestión
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {gestionAbierta && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-[#0f172a] border border-slate-700 shadow-2xl py-2 z-50">
                  <p className="px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Operación y Cancha
                  </p>
                  {(esDelegado || esAdminAsociacion || esAdminGeneral) && (
                    <Link
                      href="/dashboard/mi-club"
                      onClick={cerrarTodo}
                      className="block px-3.5 py-2 text-sm text-slate-200 hover:bg-slate-800 hover:text-white transition"
                    >
                      Mi Club
                    </Link>
                  )}
                  {(esTurno || esArbitro || esAdminAsociacion || esAdminGeneral) && (
                    <>
                      <Link
                        href="/dashboard/planilla"
                        onClick={cerrarTodo}
                        className="block px-3.5 py-2 text-sm text-slate-200 hover:bg-slate-800 hover:text-white transition"
                      >
                        Planilla Arbitral
                      </Link>
                      <Link
                        href="/dashboard/liguilla"
                        onClick={cerrarTodo}
                        className="block px-3.5 py-2 text-sm text-slate-200 hover:bg-slate-800 hover:text-white transition"
                      >
                        Liguilla
                      </Link>
                    </>
                  )}
                  {(esMultimedia || esAdminAsociacion || esAdminGeneral) && (
                    <Link
                      href="/admin/multimedia"
                      onClick={cerrarTodo}
                      className="block px-3.5 py-2 text-sm text-slate-200 hover:bg-slate-800 hover:text-white transition"
                    >
                      Configurar En Vivo
                    </Link>
                  )}

                  {(esAdminAsociacion || esAdminGeneral) && (
                    <>
                      <hr className="my-1.5 border-slate-800" />
                      <p className="px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Administración Liga
                      </p>
                      <Link
                        href="/admin/finanzas"
                        onClick={cerrarTodo}
                        className="block px-3.5 py-2 text-sm text-slate-200 hover:bg-slate-800 hover:text-white transition"
                      >
                        Finanzas
                      </Link>
                      <Link
                        href="/admin/tribunal"
                        onClick={cerrarTodo}
                        className="block px-3.5 py-2 text-sm text-slate-200 hover:bg-slate-800 hover:text-white transition"
                      >
                        Tribunal de Disciplina
                      </Link>
                      <Link
                        href="/admin/torneos"
                        onClick={cerrarTodo}
                        className="block px-3.5 py-2 text-sm text-slate-200 hover:bg-slate-800 hover:text-white transition"
                      >
                        Torneos
                      </Link>
                      <Link
                        href="/admin/usuarios"
                        onClick={cerrarTodo}
                        className="block px-3.5 py-2 text-sm text-slate-200 hover:bg-slate-800 hover:text-white transition"
                      >
                        Perfiles y Roles
                      </Link>
                      <Link
                        href="/admin/configuracion"
                        onClick={cerrarTodo}
                        className="block px-3.5 py-2 text-sm text-slate-200 hover:bg-slate-800 hover:text-white transition"
                      >
                        Configuración
                      </Link>
                      <hr className="my-1.5 border-slate-800" />
                      <button
                        type="button"
                        onClick={() => {
                          descargarArchivoAuditoria();
                          cerrarTodo();
                        }}
                        className="w-full text-left px-3.5 py-2 text-sm text-slate-300 hover:bg-slate-800 flex items-center gap-2 transition"
                      >
                        <Download className="w-4 h-4" />
                        Descargar Bitácora
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="ml-2 pl-2 border-l border-slate-800">
            {user ? (
              <button
                onClick={() => signOut(auth)}
                className="px-3.5 py-2 rounded-lg text-sm font-medium text-slate-200 border border-slate-700 hover:bg-slate-800 flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" />
                Salir
              </button>
            ) : (
              <Link
                href="/login"
                className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-700 hover:bg-blue-600 text-white flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" />
                Ingresar
              </Link>
            )}
          </div>
        </nav>
      </div>

      {/* Menú Móvil */}
      {menuAbierto && (
        <div className="xl:hidden bg-[#0b1221] border-t border-slate-800 px-4 py-4 space-y-3 shadow-2xl">
          <div className="flex flex-col space-y-1">
            <Link href="/" onClick={cerrarTodo} className={linkClass("/")}>
              Inicio
            </Link>
            <Link href="/tablas" onClick={cerrarTodo} className={linkClass("/tablas")}>
              Posiciones
            </Link>
            <Link href="/goleadores" onClick={cerrarTodo} className={linkClass("/goleadores")}>
              Goleadores
            </Link>
            <Link href="/fixture" onClick={cerrarTodo} className={linkClass("/fixture")}>
              Fixture
            </Link>
            <Link href="/hazte-fan" onClick={cerrarTodo} className={linkClass("/hazte-fan")}>
              Hazte Fan
            </Link>
            {/*<Link href="/ia-deportiva" onClick={cerrarTodo} className={linkClass("/ia-deportiva")}>
              Noticias IA
            </Link>
            <Link href="/manual" onClick={cerrarTodo} className={linkClass("/manual")}>
              Manual de Usuario
            </Link>*/}
          </div>

          {tieneGestion && (
            <div className="pt-3 border-t border-slate-800 flex flex-col space-y-1">
              <p className="px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Gestión ({rol})
              </p>
              {(esDelegado || esAdminAsociacion || esAdminGeneral) && (
                <Link href="/dashboard/mi-club" onClick={cerrarTodo} className={linkClass("/dashboard/mi-club")}>
                  Mi Club
                </Link>
              )}
              {(esTurno || esArbitro || esAdminAsociacion || esAdminGeneral) && (
                <>
                  <Link href="/dashboard/planilla" onClick={cerrarTodo} className={linkClass("/dashboard/planilla")}>
                    Planilla Arbitral
                  </Link>
                  <Link href="/dashboard/liguilla" onClick={cerrarTodo} className={linkClass("/dashboard/liguilla")}>
                    Liguilla
                  </Link>
                </>
              )}
              {(esMultimedia || esAdminAsociacion || esAdminGeneral) && (
                <Link href="/admin/multimedia" onClick={cerrarTodo} className={linkClass("/admin/multimedia")}>
                  Configurar En Vivo
                </Link>
              )}
              {(esAdminAsociacion || esAdminGeneral) && (
                <>
                  <Link href="/admin/finanzas" onClick={cerrarTodo} className={linkClass("/admin/finanzas")}>
                    Finanzas
                  </Link>
                  <Link href="/admin/tribunal" onClick={cerrarTodo} className={linkClass("/admin/tribunal")}>
                    Tribunal de Disciplina
                  </Link>
                  <Link href="/admin/torneos" onClick={cerrarTodo} className={linkClass("/admin/torneos")}>
                    Torneos
                  </Link>
                  <Link href="/admin/usuarios" onClick={cerrarTodo} className={linkClass("/admin/usuarios")}>
                    Perfiles y Roles
                  </Link>
                  <Link href="/admin/configuracion" onClick={cerrarTodo} className={linkClass("/admin/configuracion")}>
                    Configuración
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      descargarArchivoAuditoria();
                      cerrarTodo();
                    }}
                    className="text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800"
                  >
                    Descargar Bitácora TXT
                  </button>
                </>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-slate-800">
            {user ? (
              <button
                onClick={() => {
                  signOut(auth);
                  cerrarTodo();
                }}
                className="w-full py-2.5 rounded-lg text-sm font-medium text-slate-200 border border-slate-700 hover:bg-slate-800"
              >
                Cerrar Sesión
              </button>
            ) : (
              <Link
                href="/login"
                onClick={cerrarTodo}
                className="block w-full text-center py-2.5 rounded-lg text-sm font-medium bg-blue-700 text-white"
              >
                Ingresar
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}