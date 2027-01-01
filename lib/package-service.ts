// 패키지 효율 게시판 Firestore CRUD 서비스

import {
  collection,
  doc,
  addDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  limit as firestoreLimit,
  startAfter,
  Timestamp,
  serverTimestamp,
  DocumentSnapshot,
} from 'firebase/firestore';
import { db } from './firebase-firestore';
import type {
  PackagePost,
  PackagePostCreateData,
  PackageListOptions,
} from '@/types/package';

const COLLECTION = 'packagePosts';

// ─── 생성 ───

/** 패키지 게시물 생성 → 생성된 문서 ID 반환 */
export async function createPackagePost(
  data: PackagePostCreateData,
): Promise<string> {
  const docData = {
    ...data,
    viewCount: 0,
    likeCount: 0,
    sosoCount: 0,
    commentCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, COLLECTION), docData);
  return docRef.id;
}

// ─── 목록 조회 ───

/** 게시물 목록 (페이지네이션) */
export async function getPackagePosts(options: PackageListOptions): Promise<{
  posts: PackagePost[];
  lastDoc: DocumentSnapshot | null;
}> {
  const { sortBy, limit: pageSize, startAfterDoc } = options;

  const constraints: any[] = [orderBy(sortBy, 'desc')];

  if (startAfterDoc) {
    // 서버(ISR)가 넘긴 1페이지 커서는 스냅샷이 아니라 createdAt 값이다 — startAfter 는 정렬 필드 값도 받는다.
    // 정렬이 createdAt 하나뿐이라 값 하나로 위치가 정해진다.
    const cursor =
      typeof startAfterDoc.seconds === 'number' && typeof startAfterDoc.nanoseconds === 'number'
        ? new Timestamp(startAfterDoc.seconds, startAfterDoc.nanoseconds)
        : startAfterDoc;
    constraints.push(startAfter(cursor));
  }

  constraints.push(firestoreLimit(pageSize));

  const q = query(collection(db, COLLECTION), ...constraints);
  const snapshot = await getDocs(q);

  const posts: PackagePost[] = snapshot.docs.map((docSnap) => ({
    id: docSnap.id,
    ...docSnap.data(),
  })) as PackagePost[];

  const lastDoc =
    snapshot.docs.length > 0
      ? snapshot.docs[snapshot.docs.length - 1]
      : null;

  return { posts, lastDoc };
}

// ─── 단건 조회 ───

/** 게시물 단건 조회 */
export async function getPackagePost(
  postId: string,
): Promise<PackagePost | null> {
  const docSnap = await getDoc(doc(db, COLLECTION, postId));
  if (!docSnap.exists()) return null;
  return { id: docSnap.id, ...docSnap.data() } as PackagePost;
}

// ─── 수정 ───

/** 게시물 수정 */
export async function updatePackagePost(
  postId: string,
  data: Partial<PackagePost>,
): Promise<void> {
  const { id, createdAt, ...updateData } = data as any;
  await updateDoc(doc(db, COLLECTION, postId), {
    ...updateData,
    updatedAt: serverTimestamp(),
  });
}

// ─── 삭제 ───

/** 게시물 삭제 */
export async function deletePackagePost(postId: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTION, postId));
}
