import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { exportFirestoreDatabase } from '@/lib/firestore-db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('crm_admin_token');
    if (!token?.value) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const dump = await exportFirestoreDatabase();
    const dateStamp = new Date().toISOString().split('T')[0];

    return new NextResponse(JSON.stringify(dump, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="innovateria-firestore-backup-${dateStamp}.json"`,
      },
    });
  } catch (err: any) {
    console.error('Firestore export error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to export Firestore database' },
      { status: 500 }
    );
  }
}
