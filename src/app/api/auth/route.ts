import { NextRequest, NextResponse } from 'next/server';
import {
  AUTH_COOKIE_NAME,
  VRAK_USER,
  createSessionToken,
  isRequestAuthenticated,
  verifyCredentials,
} from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const { username, identifier, password } = await req.json();
    const userInput = username ?? identifier ?? '';

    if (!String(userInput).trim() || !password) {
      return NextResponse.json(
        { error: 'Usuario y contraseña son obligatorios.' },
        { status: 400 }
      );
    }

    if (!verifyCredentials(String(userInput), String(password))) {
      return NextResponse.json(
        { error: 'Credenciales incorrectas.' },
        { status: 401 }
      );
    }

    const token = createSessionToken();
    const response = NextResponse.json({
      success: true,
      message: 'Sesión de curador iniciada.',
      user: VRAK_USER,
    });

    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 14, // 14 días
      path: '/',
    });

    return response;
  } catch {
    return NextResponse.json({ error: 'Error al procesar la autenticación.' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  if (isRequestAuthenticated(req)) {
    return NextResponse.json({ authenticated: true, user: VRAK_USER });
  }
  return NextResponse.json({ authenticated: false });
}

export async function DELETE() {
  const response = NextResponse.json({ success: true, message: 'Sesión de curador cerrada.' });
  response.cookies.delete(AUTH_COOKIE_NAME);
  return response;
}
