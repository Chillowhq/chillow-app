"use client"

import { Suspense, useEffect, useState } from "react"
import { useParams, useSearchParams } from "next/navigation"
import TableMenuView from "@/components/table-menu-view"
import { MenuPageSkeleton } from "@/components/customer-loading-skeletons"
import { getStoredBusinessId, saveBusinessId } from "@/lib/guest-session"

function SavedMealsContent() {
  const params = useParams()
  const searchParams = useSearchParams()
  const servicePointId = params.servicePointId as string
  const businessIdFromUrl = searchParams.get("businessId")
  const [businessId, setBusinessId] = useState<string | null>(null)

  useEffect(() => {
    const id = businessIdFromUrl || getStoredBusinessId()
    if (!id) return
    saveBusinessId(id)
    setBusinessId(id)
  }, [businessIdFromUrl])

  if (!businessId) return <MenuPageSkeleton />

  return <TableMenuView businessId={businessId} servicePointId={servicePointId} view="saved" />
}

export default function SavedMealsPage() {
  return (
    <Suspense fallback={<MenuPageSkeleton />}>
      <SavedMealsContent />
    </Suspense>
  )
}
