import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { data } from "@/lib/data";
import type { AuthUser, GradeLevel, SignUpInput, SignUpResult } from "@/types/database";
import { uid } from "@/lib/utils";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<AuthUser>;
  signUp: (input: SignUpInput) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  updateProfile: (patch: {
    full_name?: string;
    phone?: string;
    grade_level?: GradeLevel;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const tokenKey = (userId: string) => `elmestar.session-token.${userId}`;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const tokenRef = useRef<string | null>(null);
  const conflictRef = useRef(false);
  const queryClient = useQueryClient();

  const signOut = useCallback(async () => {
    const current = user;
    if (current) window.localStorage.removeItem(tokenKey(current.id));
    try {
      await data.signOut();
    } finally {
      tokenRef.current = null;
      setUser(null);
      queryClient.clear();
    }
  }, [queryClient, user]);

  const handleConflict = useCallback(
    async (reason: "device" | "suspended" | "revoked" | "pending" = "device") => {
      if (conflictRef.current) return;
      conflictRef.current = true;
      if (reason === "suspended") {
        toast.error("تم إيقاف حسابك", {
          description: "حسابك موقوف حاليًا. تواصل مع الدعم لإعادة تفعيله.",
          duration: 9000,
        });
      } else if (reason === "revoked") {
        toast.info("تم إنهاء الجلسة من الإدارة", {
          description: "سجّل الدخول تاني عشان تكمّل من نفس المكان.",
          duration: 9000,
        });
      } else if (reason === "pending") {
        toast.info("حسابك في انتظار موافقة الإدارة", {
          description: "هيتم تفعيل حسابك قريبًا. لو استمرت المشكلة كلّم الدعم على واتساب.",
          duration: 9000,
        });
      } else {
        toast.error("تم تسجيل الدخول من جهاز آخر", {
          description:
            "لأمان حسابك، تم إنهاء الجلسة على الجهاز ده. لو مش انت، غيّر كلمة المرور.",
          duration: 9000,
        });
      }
      await signOut();
    },
    [signOut],
  );

  useEffect(() => {
    let alive = true;
    data
      .getCurrentUser()
      .then((current) => {
        if (alive) setUser(current);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    // Keep the view in sync when the session ends elsewhere (expired refresh
    // token, another tab signing out, or a revoked account).
    const unsubscribe = data.onAuthChange((next) => {
      if (!alive || next) return;
      // Only react to a lost session; sign-in is driven by signIn() itself so
      // the profile snapshot can never race the active-session marker.
      setUser(null);
      queryClient.clear();
    });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, [queryClient]);

  useEffect(() => {
    if (!user) {
      tokenRef.current = null;
      conflictRef.current = false;
      return;
    }
    if (user.status !== "active") {
      void handleConflict(
        user.status === "suspended"
          ? "suspended"
          : user.status === "pending"
            ? "pending"
            : "revoked",
      );
      return;
    }
    const key = tokenKey(user.id);
    let token = window.localStorage.getItem(key);

    if (!token) {
      token = uid("session");
      window.localStorage.setItem(key, token);
      void data.setActiveSession(user.id, token).catch(() => undefined);
    }
    tokenRef.current = token;

    if (user.active_session_id && user.active_session_id !== token) {
      void handleConflict();
      return;
    }
    if (!user.active_session_id) {
      void data.setActiveSession(user.id, token).catch(() => undefined);
    }

    const unsubscribe = data.subscribeSession(user.id, (activeSessionId) => {
      if (!activeSessionId || activeSessionId === tokenRef.current) return;
      const reason =
        activeSessionId === "suspended"
          ? "suspended"
          : activeSessionId === "revoked"
            ? "revoked"
            : activeSessionId === "pending"
              ? "pending"
              : "device";
      void handleConflict(reason);
    });
    return unsubscribe;
  }, [user, handleConflict]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const authenticated = await data.signIn(email, password);
      const token = uid("session");
      window.localStorage.setItem(tokenKey(authenticated.id), token);
      tokenRef.current = token;
      await data.setActiveSession(authenticated.id, token);
      conflictRef.current = false;
      const refreshed = (await data.getCurrentUser()) ?? {
        ...authenticated,
        active_session_id: token,
      };
      setUser(refreshed);
      queryClient.clear();
      return refreshed;
    },
    [queryClient],
  );

  const signUp = useCallback(
    async (input: SignUpInput) => {
      const result = await data.signUp(input);
      if (result.user) {
        const token = uid("session");
        window.localStorage.setItem(tokenKey(result.user.id), token);
        tokenRef.current = token;
        await data.setActiveSession(result.user.id, token);
        conflictRef.current = false;
        const refreshed = (await data.getCurrentUser()) ?? {
          ...result.user,
          active_session_id: token,
        };
        setUser(refreshed);
        queryClient.clear();
        return { ...result, user: refreshed };
      }
      return result;
    },
    [queryClient],
  );

  const updateProfile = useCallback(
    async (patch: { full_name?: string; phone?: string; grade_level?: GradeLevel }) => {
      const updated = await data.updateProfile(patch);
      setUser((current) => (current ? { ...current, ...updated } : updated));
    },
    [],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAdmin: user?.role === "admin",
        signIn,
        signUp,
        signOut,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
