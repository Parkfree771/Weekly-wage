import { NextResponse } from 'next/server';
import { getAdminStorage } from '@/lib/firebase-admin';

/**
 * candles.json 반환 — 종목별 일봉(시가·고가·저가·종가)
 * - 수집할 때마다 오늘 봉이 바뀌므로 price-latest 태그로 같이 퍼지된다.
 */
export async function GET() {
  try {
    const storage = getAdminStorage();
    const bucketName = process.env.FIREBASE_STORAGE_BUCKET;

    if (!bucketName) {
      throw new Error('FIREBASE_STORAGE_BUCKET 환경 변수가 설정되지 않았습니다.');
    }

    const bucket = storage.bucket(bucketName);
    const file = bucket.file('candles.json');
    const [contents] = await file.download();
    const candles = JSON.parse(contents.toString());

    return NextResponse.json(candles, {
      headers: {
        'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=3600, stale-while-revalidate=600',
        'Netlify-Cache-Tag': 'price-latest',
        'Cache-Control': 'public, max-age=0, must-revalidate',
      },
    });

  } catch (error) {
    console.error('[/api/price-data/candles] 오류:', error);

    return NextResponse.json(
      { error: 'Failed to fetch candles' },
      { status: 503, headers: { 'Netlify-CDN-Cache-Control': 'public, s-maxage=30', 'Cache-Control': 'no-store' } }
    );
  }
}
