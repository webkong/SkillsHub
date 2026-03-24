import "next-auth";
import "@auth/core/types";
import "@auth/core/jwt";
import "@auth/core/adapters";

declare module "@auth/core/adapters" {
  interface AdapterUser {
    role?: string;
  }
}

declare module "@auth/core/types" {
  interface User {
    role?: string;
  }

  interface DefaultSession {
    user?: User & {
      id: string;
      role: string;
    };
  }

  interface Session {
    user: {
      id: string;
      role: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
    };
  }
}

declare module "next-auth" {
  interface User {
    role?: string;
  }

  interface Session {
    user: {
      id: string;
      role: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
    };
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id?: string;
    role?: string;
  }
}
