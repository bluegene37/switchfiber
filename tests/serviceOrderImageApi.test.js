import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { getDirectImageUrl, fileResultToDataUrl, unwrapApiPayload, dataUriToBlob, isRenderableImageUrl } from '../src/utils/imageActions.js'
/*
import { ServiceOrderService } from '../src/services/serviceOrders.js'
*/
// Gene - Nov, 24, 2026: Import Service Order image upload helpers for Create and Edit multipart regression tests
import {
  ServiceOrderService,
  sanitizeServiceOrderCreatePayload,
  hasServiceOrderUploadableImages,
  buildServiceOrderMultipartFormData,
  buildServiceOrderCreateRequest,
  buildServiceOrderPatchRequest,
  normalizeServiceOrderImagesResponse,
  extractServiceOrderImageUrl,
  normalizeServiceOrderSummary,
  resolveServiceOrderCreateAssignees
} from '../src/services/serviceOrders.js'
import apiClient from '../src/services/api.js'
import { useServiceOrderStore } from '../src/stores/serviceOrders.js'
// Gene - Dec, 2, 2026: Import mapSubscriberToServiceOrderDraft to verify Subscriber-to-ServiceOrder Create JSON payload
import { mapSubscriberToServiceOrderDraft } from '../src/utils/subscriberServiceOrder.js'

// Gene - Nov 5, 2026: Comprehensive test suite for Service Order Image API, caching, and multipart update integration
describe('Service Order Image API & Multipart Integration Suite', () => {
  test('ServiceOrderService exposes getServiceOrderImage method', () => {
    assert.equal(typeof ServiceOrderService.getServiceOrderImage, 'function')
    assert.equal(typeof ServiceOrderService.getServiceOrders, 'function')
    assert.equal(typeof ServiceOrderService.updateServiceOrder, 'function')
  })

  test('useServiceOrderStore exposes fetchServiceOrderImage action', () => {
    assert.equal(typeof useServiceOrderStore, 'function')
    assert.equal(useServiceOrderStore.$id, 'serviceOrders')
  })

  test('fileResultToDataUrl accurately maps all 5 Service Order image fields from GetServiceOrderImage response', () => {
    const mockApiResponse = {
      clientSignatureFile: {
        fileContents: '/9j/4AAQSkZJRgABAQEASABIAAD',
        contentType: 'image/jpeg',
        fileDownloadName: 'signature.jpg'
      },
      image1File: {
        fileContents: '/9j/4AAQSkZJRgABAQEASABIAAD',
        contentType: 'image/jpeg',
        fileDownloadName: 'image1.jpg'
      },
      image2File: {
        fileContents: '/9j/4AAQSkZJRgABAQEASABIAAD',
        contentType: 'image/jpeg',
        fileDownloadName: 'image2.jpg'
      },
      image3File: {
        fileContents: '/9j/4AAQSkZJRgABAQEASABIAAD',
        contentType: 'image/jpeg',
        fileDownloadName: 'image3.jpg'
      },
      houseFrontPictureFile: {
        fileContents: '/9j/4AAQSkZJRgABAQEASABIAAD',
        contentType: 'image/jpeg',
        fileDownloadName: 'house.jpg'
      }
    }

    const unwrapped = unwrapApiPayload({ data: mockApiResponse })
    assert.ok(unwrapped)

    const mapping = {
      clientSignature: unwrapped.clientSignatureFile,
      image1: unwrapped.image1File,
      image2: unwrapped.image2File,
      image3: unwrapped.image3File,
      houseFrontPicture: unwrapped.houseFrontPictureFile
    }

    for (const [key, fileObj] of Object.entries(mapping)) {
      const dataUrl = fileResultToDataUrl(fileObj)
      assert.ok(dataUrl, `Data URL generated for ${key}`)
      assert.ok(isRenderableImageUrl(dataUrl), `${key} should be renderable`)
      assert.ok(dataUrl.startsWith('data:image/'), `${key} has data URI scheme`)
    }
  })

  test('Service Order multipart update preserves existing photos as Blobs when not removed or replaced', () => {
    const validDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='
    const editFormData = {
      id: 2,
      fullName: 'Juan Dela Cruz',
      contactNumber: '09123456789',
      visitStatus: 'In Progress',
      clientSignature: validDataUrl,
      image1: validDataUrl,
      image2: validDataUrl,
      image3: validDataUrl,
      houseFrontPicture: validDataUrl
    }

    const files = {} // No new files
    const removed = {} // No files removed

    const form = new FormData()
    const normalizeColKey = (col) => String(col || '').toLowerCase().replace(/_/g, '')

    const attachSoPhoto = (colKey, formField, fallbackFileName) => {
      const norm = normalizeColKey(colKey)
      const newlySelected = files[colKey] || files[norm] || files[formField] || files[normalizeColKey(formField)]
      if (newlySelected && (newlySelected instanceof Blob || (typeof File !== 'undefined' && newlySelected instanceof File))) {
        form.append(formField, newlySelected, newlySelected.name || fallbackFileName)
        return
      }
      if (removed[colKey] || removed[norm] || removed[formField] || removed[normalizeColKey(formField)]) {
        return
      }
      const existingDataUrl = editFormData[colKey] || editFormData[formField]
      if (typeof existingDataUrl === 'string' && existingDataUrl.startsWith('data:image/')) {
        const blob = dataUriToBlob(existingDataUrl)
        if (blob) {
          form.append(formField, blob, fallbackFileName)
        }
      }
    }

    attachSoPhoto('clientSignature', 'ClientSignature', 'clientSignature.jpg')
    attachSoPhoto('image1', 'Image1', 'image1.jpg')
    attachSoPhoto('image2', 'Image2', 'image2.jpg')
    attachSoPhoto('image3', 'Image3', 'image3.jpg')
    attachSoPhoto('houseFrontPicture', 'HouseFrontPicture', 'houseFrontPicture.jpg')

    assert.ok(form.has('ClientSignature'), 'ClientSignature preserved as FormData entry')
    assert.ok(form.has('Image1'), 'Image1 preserved as FormData entry')
    assert.ok(form.has('Image2'), 'Image2 preserved as FormData entry')
    assert.ok(form.has('Image3'), 'Image3 preserved as FormData entry')
    assert.ok(form.has('HouseFrontPicture'), 'HouseFrontPicture preserved as FormData entry')

    const preservedBlob = form.get('Image1')
    assert.ok(preservedBlob instanceof Blob, 'Preserved image should be a Blob instance')
    assert.equal(preservedBlob.type, 'image/jpeg', 'Preserved image retains accurate MIME type')
  })

  test('Service Order multipart update omits explicitly removed photos', () => {
    const validDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='
    const editFormData = {
      id: 2,
      clientSignature: validDataUrl,
      image1: validDataUrl
    }

    const files = {}
    const removed = { image1: true } // User clicked Clear on image1

    const form = new FormData()
    const normalizeColKey = (col) => String(col || '').toLowerCase().replace(/_/g, '')

    const attachSoPhoto = (colKey, formField, fallbackFileName) => {
      const norm = normalizeColKey(colKey)
      const newlySelected = files[colKey] || files[norm]
      if (newlySelected && (newlySelected instanceof Blob || (typeof File !== 'undefined' && newlySelected instanceof File))) {
        form.append(formField, newlySelected, newlySelected.name || fallbackFileName)
        return
      }
      if (removed[colKey] || removed[norm]) {
        return
      }
      const existingDataUrl = editFormData[colKey]
      if (typeof existingDataUrl === 'string' && existingDataUrl.startsWith('data:image/')) {
        const blob = dataUriToBlob(existingDataUrl)
        if (blob) {
          form.append(formField, blob, fallbackFileName)
        }
      }
    }

    attachSoPhoto('clientSignature', 'ClientSignature', 'clientSignature.jpg')
    attachSoPhoto('image1', 'Image1', 'image1.jpg')

    assert.ok(form.has('ClientSignature'), 'ClientSignature should be preserved')
    assert.equal(form.has('Image1'), false, 'Image1 was explicitly removed and must not be in FormData')
  })

  test('Service Order multipart update prefers newly selected files over existing data URLs', () => {
    const existingDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='
    const newFileBlob = new Blob(['new-photo-bytes'], { type: 'image/png' })
    newFileBlob.name = 'newly_taken_site_photo.png'

    const editFormData = {
      id: 2,
      houseFrontPicture: existingDataUrl
    }

    const files = { housefrontpicture: newFileBlob }
    const removed = {}

    const form = new FormData()
    const normalizeColKey = (col) => String(col || '').toLowerCase().replace(/_/g, '')

    const attachSoPhoto = (colKey, formField, fallbackFileName) => {
      const norm = normalizeColKey(colKey)
      const newlySelected = files[colKey] || files[norm]
      if (newlySelected && (newlySelected instanceof Blob || (typeof File !== 'undefined' && newlySelected instanceof File))) {
        form.append(formField, newlySelected, newlySelected.name || fallbackFileName)
        return
      }
      if (removed[colKey] || removed[norm]) {
        return
      }
      const existing = editFormData[colKey]
      if (typeof existing === 'string' && existing.startsWith('data:image/')) {
        const blob = dataUriToBlob(existing)
        if (blob) {
          form.append(formField, blob, fallbackFileName)
        }
      }
    }

    attachSoPhoto('houseFrontPicture', 'HouseFrontPicture', 'houseFrontPicture.jpg')

    assert.ok(form.has('HouseFrontPicture'), 'HouseFrontPicture must be present')
    const attached = form.get('HouseFrontPicture')
    assert.equal(attached.type, 'image/png', 'Newly selected PNG must override old JPEG')
  })

  test('OpenAPI spec contains GetServiceOrderImage and multipart PUT /api/ServiceOrders/{id}', async () => {
    const fs = await import('node:fs')
    const spec = JSON.parse(fs.readFileSync('openapi.json', 'utf8'))
    
    // Check GetServiceOrderImage path
    assert.ok(spec.paths['/api/ServiceOrders/{id}/GetServiceOrderImage'], 'Path /api/ServiceOrders/{id}/GetServiceOrderImage must exist in spec')
    assert.ok(spec.paths['/api/ServiceOrders/{id}/GetServiceOrderImage'].get, 'GET method exists on GetServiceOrderImage')

    // Check PUT multipart schema
    const putOp = spec.paths['/api/ServiceOrders/{id}']?.put
    assert.ok(putOp, 'PUT method exists on /api/ServiceOrders/{id}')
    const multipart = putOp.requestBody?.content?.['multipart/form-data']
    assert.ok(multipart, 'PUT requestBody supports multipart/form-data')
    const props = multipart.schema?.properties || {}
    assert.ok(props.ClientSignature, 'ClientSignature supported')
    assert.ok(props.Image1, 'Image1 supported')
    assert.ok(props.Image2, 'Image2 supported')
    assert.ok(props.Image3, 'Image3 supported')
    assert.ok(props.HouseFrontPicture, 'HouseFrontPicture supported')
  })

  test('isServiceOrderEndpoint matching normalizes leading slashes, trailing slashes, hyphens and underscores', () => {
    const isServiceOrderEndpoint = (endpoint) => {
      const ep = (endpoint || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '').replace(/[-_]/g, '')
      return ep === 'serviceorders' || ep === 'serviceorder'
    }

    assert.equal(isServiceOrderEndpoint('ServiceOrders'), true)
    assert.equal(isServiceOrderEndpoint('/ServiceOrders'), true)
    assert.equal(isServiceOrderEndpoint('/ServiceOrders/'), true)
    assert.equal(isServiceOrderEndpoint('serviceorders'), true)
    assert.equal(isServiceOrderEndpoint('service-orders'), true)
    assert.equal(isServiceOrderEndpoint('service_orders'), true)
    assert.equal(isServiceOrderEndpoint('/api/serviceorders'), false)
    assert.equal(isServiceOrderEndpoint('JobOrders'), false)
    assert.equal(isServiceOrderEndpoint('Applications'), false)
  })

  // Gene - Nov, 24, 2026: Unit tests for Create sanitization, uploadable image detection, FormData builder, and header stripping
  test('sanitizeServiceOrderCreatePayload strips base64/blob image strings and empty or literal-null numeric/date fields', () => {
    const validDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ=='
    const blob = new Blob(['img'], { type: 'image/png' })
    const rawCreatePayload = {
      fullName: 'Maria Santos',
      visitStatus: 'Scheduled',
      clientSignature: validDataUrl,
      image1: 'blob:http://localhost/123',
      image2: blob,
      image3: 'https://cdn.example.com/existing.jpg',
      houseFrontPicture: validDataUrl,
      itemQuantity: '',
      itemQuantity1: 'null',
      itemQuantity2: null,
      itemQuantity3: '2',
      serviceCharge: '',
      duration: 'null',
      dateInstalled: '',
      techModifiedDate: undefined,
      assignedDate: '2026-11-24T10:00:00.000Z',
      createdDate: '2026-11-24T15:00:00.000'
    }

    const sanitized = sanitizeServiceOrderCreatePayload(rawCreatePayload)

    assert.equal(sanitized.fullName, 'Maria Santos')
    assert.equal(sanitized.visitStatus, 'Scheduled')
    assert.equal('clientSignature' in sanitized, false, 'base64 clientSignature must be stripped')
    assert.equal('image1' in sanitized, false, 'blob: image1 must be stripped')
    assert.equal('image2' in sanitized, false, 'Blob image2 must be stripped')
    assert.equal(sanitized.image3, 'https://cdn.example.com/existing.jpg', 'non-base64 URL string may pass through')
    assert.equal('houseFrontPicture' in sanitized, false, 'base64 houseFrontPicture must be stripped')

    assert.equal('itemQuantity' in sanitized, false, 'empty itemQuantity must be omitted')
    assert.equal('itemQuantity1' in sanitized, false, 'literal "null" itemQuantity1 must be omitted')
    assert.equal('itemQuantity2' in sanitized, false, 'null itemQuantity2 must be omitted')
    assert.equal(sanitized.itemQuantity3, '2', 'valid itemQuantity3 preserved')
    assert.equal('serviceCharge' in sanitized, false, 'empty serviceCharge must be omitted')
    assert.equal('duration' in sanitized, false, 'literal "null" duration must be omitted')
    assert.equal('dateInstalled' in sanitized, false, 'empty dateInstalled must be omitted')
    assert.equal('techModifiedDate' in sanitized, false, 'undefined techModifiedDate must be omitted')
    assert.equal(sanitized.assignedDate, '2026-11-24T10:00:00.000Z')
    assert.equal(sanitized.createdDate, '2026-11-24T15:00:00.000')
  })

  test('hasServiceOrderUploadableImages detects Files/Blobs and data URIs while respecting removed flags', () => {
    const validDataUrl = 'data:image/png;base64,iVBORw0KGgo='
    const fileBlob = new Blob(['bytes'], { type: 'image/jpeg' })

    assert.equal(hasServiceOrderUploadableImages({}, {}, {}), false)
    assert.equal(hasServiceOrderUploadableImages({}, { image1: 'https://example.com/a.jpg' }, {}), false)
    assert.equal(hasServiceOrderUploadableImages({ image2: fileBlob }, {}, {}), true)
    assert.equal(hasServiceOrderUploadableImages({}, { houseFrontPicture: validDataUrl }, {}), true)
    assert.equal(hasServiceOrderUploadableImages({ image2: fileBlob }, { image2: validDataUrl }, { image2: true }), false)
  })

  test('buildServiceOrderMultipartFormData attaches all 5 IFormFile fields, preserves existing images, omits removed/empty numeric/date fields', () => {
    const validDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='
    const newPng = new Blob(['png-bytes'], { type: 'image/png' })
    newPng.name = 'site1.png'

    const payload = {
      id: 901,
      fullName: 'Pedro Penduko',
      visitStatus: 'In Progress',
      createdDate: '2026-11-24T08:00:00.000Z',
      modifiedBy: '1',
      modifiedDate: '2026-11-24T09:00:00.000Z',
      dateInstalled: '',
      techModifiedDate: 'null',
      assignedDate: null,
      startTimestamp: '09:30:00',
      stopTimestamp: '',
      duration: '',
      itemQuantity: '',
      itemQuantity1: '3',
      itemQuantity2: 'null',
      itemQuantity10: undefined,
      serviceCharge: '',
      clientSignature: validDataUrl,
      image1: ''
    }

    const form = buildServiceOrderMultipartFormData({
      payload,
      files: { image1: newPng },
      removed: { image3: true },
      existingImages: {
        clientSignature: validDataUrl,
        image2: validDataUrl,
        image3: validDataUrl,
        houseFrontPicture: validDataUrl
      },
      serializeTime: (val) => (val ? `2026-11-24T${val}` : null),
      getFieldType: (key) => {
        const lower = key.toLowerCase()
        if (lower === 'starttimestamp' || lower === 'stoptimestamp') return 'time'
        if (lower === 'dateinstalled' || lower === 'techmodifieddate' || lower === 'assigneddate') return 'date'
        return 'text'
      },
      isAuditField: (key) => ['id', 'createdby', 'createddate', 'modifiedby', 'modifieddate'].includes(key.toLowerCase())
    })

    // Scalar fields & omissions
    assert.equal(form.get('id'), '901')
    assert.equal(form.get('fullName'), 'Pedro Penduko')
    assert.equal(form.get('createdDate'), '2026-11-24T08:00:00.000Z')
    assert.equal(form.get('itemQuantity1'), '3')
    assert.equal(form.get('startTimestamp'), '2026-11-24T09:30:00')

    assert.equal(form.has('itemQuantity'), false, 'empty itemQuantity must be omitted')
    assert.equal(form.has('itemQuantity2'), false, 'literal "null" itemQuantity2 must be omitted')
    assert.equal(form.has('itemQuantity10'), false, 'undefined itemQuantity10 must be omitted')
    assert.equal(form.has('serviceCharge'), false, 'empty serviceCharge must be omitted')
    assert.equal(form.has('duration'), false, 'empty duration must be omitted')
    assert.equal(form.has('dateInstalled'), false, 'empty dateInstalled must be omitted')
    assert.equal(form.has('techModifiedDate'), false, 'literal "null" techModifiedDate must be omitted')
    assert.equal(form.has('assignedDate'), false, 'null assignedDate must be omitted')
    assert.equal(form.has('stopTimestamp'), false, 'empty stopTimestamp must be omitted')

    // 5 IFormFile photo slots
    assert.ok(form.get('Image1') instanceof Blob, 'Newly selected Image1 uploaded')
    assert.equal(form.get('Image1').type, 'image/png')
    assert.ok(form.get('ClientSignature') instanceof Blob, 'Existing ClientSignature preserved')
    assert.ok(form.get('Image2') instanceof Blob, 'Existing Image2 preserved')
    assert.equal(form.has('Image3'), false, 'Removed Image3 omitted')
    assert.ok(form.get('HouseFrontPicture') instanceof Blob, 'Existing HouseFrontPicture preserved')
  })

  // test('ServiceOrderService.updateServiceOrder strips manual Content-Type header on FormData', async () => {
  //   const fs = await import('node:fs')
  //   const content = fs.readFileSync('src/services/serviceOrders.js', 'utf8')
  //   const activeContent = content.replace(/\/\*[\s\S]*?\*\//g, '')
  //
  //   assert.equal(
  //     activeContent.includes("'Content-Type': 'multipart/form-data'"),
  //     false,
  //     'Active updateServiceOrder must not hardcode multipart/form-data without boundary'
  //   )
  //   assert.ok(
  //     activeContent.includes("delete cleanHeaders['Content-Type']") &&
  //     activeContent.includes("delete cleanHeaders['content-type']"),
  //     'Active updateServiceOrder must strip Content-Type headers for FormData'
  //   )
  // })
  // Gene - Dec, 13, 2026: verify v2 withServiceOrderV2Headers strips manual Content-Type headers for FormData
  test('ServiceOrderService v2 write helpers strip manual Content-Type header on FormData', async () => {
    const fs = await import('node:fs')
    const content = fs.readFileSync('src/services/serviceOrders.js', 'utf8')
    const activeContent = content.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

    assert.equal(
      activeContent.includes("'Content-Type': 'multipart/form-data'"),
      false,
      'Active serviceOrders.js must not hardcode multipart/form-data without boundary'
    )
    assert.ok(
      activeContent.includes("delete mergedHeaders['Content-Type']") &&
      activeContent.includes("delete mergedHeaders['content-type']"),
      'Active withServiceOrderV2Headers must strip Content-Type headers for FormData'
    )
  })

  /*
  test('DynamicApiTable wires ServiceOrders Create sanitization, follow-up multipart PUT, and shared Edit FormData builder', async () => {
    const fs = await import('node:fs')
    const content = fs.readFileSync('src/components/DynamicApiTable.vue', 'utf8')
    const activeContent = content.replace(/\/\*[\s\S]*?\*\//g, '')

    assert.ok(
      activeContent.includes('finalPayload = sanitizeServiceOrderCreatePayload(finalPayload)'),
      'Create path must sanitize ServiceOrders payload before JSON POST'
    )
    assert.ok(
      activeContent.includes('hasServiceOrderUploadableImages(createFiles, formData.value || {}, createRemoved)') &&
      activeContent.includes('buildServiceOrderMultipartFormData'),
      'Create path must perform follow-up multipart PUT via buildServiceOrderMultipartFormData when images are attached'
    )
    assert.ok(
      activeContent.includes('existingImages: editFormData.value || {}'),
      'Edit path must build ServiceOrders multipart FormData using buildServiceOrderMultipartFormData'
    )
  })
  */
  // test('ServiceOrderService.createServiceOrder and CrudService.create strip manual Content-Type headers on FormData', async () => {
  //   const fs = await import('node:fs')
  //   const soContent = fs.readFileSync('src/services/serviceOrders.js', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  //   const crudContent = fs.readFileSync('src/services/crud.js', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  //   ...
  // })
  // Gene - Dec, 13, 2026: verify ServiceOrderService.createServiceOrder, CrudService.create, and CrudService.createV2/patchV2 strip FormData Content-Type
  test('ServiceOrderService.createServiceOrder and CrudService v1/v2 writers strip manual Content-Type headers on FormData', async () => {
    const fs = await import('node:fs')
    const soContent = fs.readFileSync('src/services/serviceOrders.js', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    const crudContent = fs.readFileSync('src/services/crud.js', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

    assert.equal(
      soContent.includes("'Content-Type': 'multipart/form-data'"),
      false,
      'Active serviceOrders.js must not hardcode multipart/form-data without boundary'
    )
    assert.ok(
      soContent.includes('createServiceOrder(data, config = {})') &&
      soContent.includes('/v2/ServiceOrders') &&
      soContent.includes("delete mergedHeaders['Content-Type']") &&
      soContent.includes("delete mergedHeaders['content-type']"),
      'Active createServiceOrder must call /v2/ServiceOrders and strip Content-Type headers for FormData'
    )
    assert.ok(
      crudContent.includes('export const create = (endpoint, payload, config = {})') &&
      crudContent.includes('export const patchV2 = (endpoint, id, payload, config = {})') &&
      crudContent.includes("delete cleanHeaders['Content-Type']") &&
      crudContent.includes("delete cleanHeaders['content-type']"),
      'Active CrudService v1/v2 writers must strip Content-Type headers for FormData'
    )
  })

  // test('DynamicApiTable wires ServiceOrders Create as single multipart FormData POST without follow-up PUT', async () => {
  //   const fs = await import('node:fs')
  //   const content = fs.readFileSync('src/components/DynamicApiTable.vue', 'utf8')
  //   const activeContent = content.replace(/\/\*[\s\S]*?\*\//g, '')
  //
  //   assert.ok(
  //     activeContent.includes('const sanitizedSoCreate = sanitizeServiceOrderCreatePayload(finalPayload)') &&
  //     activeContent.includes('delete sanitizedSoCreate.id') &&
  //     activeContent.includes('files: selectedFilesByCol.value.create || {}'),
  //     'Create path must sanitize ServiceOrders scalar payload, omit id, and build multipart FormData with create files'
  //   )
  //   assert.equal(
  //     activeContent.includes('hasServiceOrderUploadableImages(createFiles, formData.value || {}, createRemoved)'),
  //     false,
  //     'Create path must not perform a separate follow-up PUT now that POST /api/ServiceOrders sends multipart/form-data'
  //   )
  //   assert.ok(
  //     activeContent.includes('existingImages: editFormData.value || {}'),
  //     'Edit path must continue building ServiceOrders multipart FormData using buildServiceOrderMultipartFormData'
  //   )
  // })
  // // Gene - Dec, 2, 2026: Assert POST /api/ServiceOrders uses application/json in OpenAPI + sanitized JSON Create in DynamicApiTable with follow-up multipart PUT for images
  // test('OpenAPI and DynamicApiTable wire ServiceOrders Create as sanitized JSON POST with follow-up multipart PUT for images', async () => {
  //   ...
  // })
  // Gene - Dec, 13, 2026: verify full /api/v2/ServiceOrders Create, Patch, Images, Summary, and Assignments wiring in UI & stores
  test('DynamicApiTable, ServiceOrderList, and Dashboard wire /api/v2/ServiceOrders Create, PATCH, Images, Summary, and Assignments', async () => {
    const fs = await import('node:fs')
    const tableContent = fs.readFileSync('src/components/DynamicApiTable.vue', 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
    const soViewContent = fs.readFileSync('src/views/ServiceOrderList.vue', 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
    const dashContent = fs.readFileSync('src/views/Dashboard.vue', 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')

    assert.ok(tableContent.includes('buildServiceOrderCreateRequest('), 'Create path must build v2 JSON/FormData payload')
    assert.ok(tableContent.includes('ServiceOrderService.createServiceOrder(finalPayload)'), 'Create path must POST to /v2/ServiceOrders')
    assert.ok(
      tableContent.includes("AssignmentsV2Service.updateEntityAssignments('ServiceOrders', createdId, createAssignees)"),
      'Create path must assign team/user via PUT /v2/ServiceOrders/{id}/assignments after creation'
    )
    assert.ok(tableContent.includes('buildServiceOrderPatchRequest('), 'Edit path must build safe partial v2 PATCH payload')
    assert.ok(tableContent.includes('ServiceOrderService.patchServiceOrder(updatedId, finalPayload, updateReqConfig)'), 'Edit path must call PATCH /v2/ServiceOrders/{id}')
    assert.ok(tableContent.includes('ServiceOrderService.patchServiceOrder(recordId, payload, config)'), 'Quick-status must call PATCH /v2/ServiceOrders/{id}')
    assert.ok(tableContent.includes('ServiceOrderService.getServiceOrderImages('), 'Image viewer must call GET /v2/ServiceOrders/{id}/images')
    assert.equal(tableContent.includes('buildServiceOrderMultipartFormData'), false, 'DynamicApiTable active code must not re-upload unchanged v1 images via buildServiceOrderMultipartFormData')

    assert.ok(soViewContent.includes('serviceOrderStore.fetchSummary'), 'ServiceOrderList must load /v2/ServiceOrders/summary')
    assert.ok(soViewContent.includes('sfa-tracker-service-orders-summary'), 'ServiceOrderList must render summary KPI cards')
    assert.ok(dashContent.includes('ServiceOrderService.getServiceOrderSummary()'), 'Dashboard must fetch /v2/ServiceOrders/summary')
  })

  test('ServiceOrderService routes Create, PATCH, Images, and Summary to /v2/ServiceOrders with audit headers', async () => {
    const origPost = apiClient.post
    const origPatch = apiClient.patch
    const origGet = apiClient.get
    const origStorage = globalThis.localStorage

    const calls = []
    globalThis.localStorage = {
      getItem: (k) => (k === 'user' ? JSON.stringify({ id: 2, email: 'admin@switchfiber.ph' }) : null)
    }
    apiClient.post = async (url, data, cfg) => { calls.push({ method: 'POST', url, data, cfg }); return { id: 17310 } }
    apiClient.patch = async (url, data, cfg) => { calls.push({ method: 'PATCH', url, data, cfg }); return { id: 17310 } }
    apiClient.get = async (url, cfg) => {
      calls.push({ method: 'GET', url, cfg })
      if (url.endsWith('/summary')) {
        return { totalServiceOrders: 17309, bySupportStatus: [{ key: 'For Visit', count: 8598 }] }
      }
      return { id: 17310, image1: null }
    }

    try {
      await ServiceOrderService.createServiceOrder({ repairCategory: 'Transfer LCP / NAP / PORT' })
      const form = new FormData()
      form.append('supportRemarks', 'Updated')
      form.append('image1', new Blob(['x'], { type: 'image/png' }), 'photo.png')
      await ServiceOrderService.updateServiceOrder(17310, form, { headers: { 'Content-Type': 'multipart/form-data' } })
      await ServiceOrderService.getServiceOrderImages(17310)
      const summary = await ServiceOrderService.getServiceOrderSummary()

      assert.equal(calls[0].method, 'POST')
      assert.equal(calls[0].url, '/v2/ServiceOrders')
      assert.equal(calls[0].cfg.headers['X-App-Source'], 'ADMIN_PORTAL')
      assert.equal(calls[0].cfg.headers['X-Actor-Email'], 'admin@switchfiber.ph')

      assert.equal(calls[1].method, 'PATCH')
      assert.equal(calls[1].url, '/v2/ServiceOrders/17310')
      assert.equal(calls[1].cfg.headers['X-App-Source'], 'ADMIN_PORTAL')
      assert.equal(calls[1].cfg.headers['X-Actor-Email'], 'admin@switchfiber.ph')
      assert.equal('Content-Type' in calls[1].cfg.headers, false, 'manual Content-Type stripped on FormData PATCH')

      assert.equal(calls[2].url, '/v2/ServiceOrders/17310/images')
      assert.equal(calls[3].url, '/v2/ServiceOrders/summary')
      assert.equal(summary.totalServiceOrders, 17309)
      assert.deepEqual(summary.bySupportStatus, [{ key: 'For Visit', count: 8598 }])
    } finally {
      apiClient.post = origPost
      apiClient.patch = origPatch
      apiClient.get = origGet
      if (origStorage === undefined) delete globalThis.localStorage
      else globalThis.localStorage = origStorage
    }
  })

  test('buildServiceOrderCreateRequest switches cleanly between JSON and v2 FormData slots', () => {
    const jsonBody = buildServiceOrderCreateRequest({
      payload: {
        id: 99,
        createdBy: '1',
        accountNumber: '202312949',
        repairCategory: 'Transfer LCP / NAP / PORT',
        assignedTeamId: '9',
        serviceCharge: '',
        dateInstalled: '0001-01-01T00:00:00'
      },
      files: {},
      removed: {}
    })
    assert.equal(jsonBody instanceof FormData, false)
    assert.equal('id' in jsonBody, false)
    assert.equal('createdBy' in jsonBody, false)
    assert.equal(jsonBody.repairCategory, 'Transfer LCP / NAP / PORT')
    assert.equal(jsonBody.assignedTeamId, 9)
    assert.equal('serviceCharge' in jsonBody, false)

    const imgBlob = new Blob(['png'], { type: 'image/png' })
    imgBlob.name = 'photo.png'
    const formBody = buildServiceOrderCreateRequest({
      payload: { accountNumber: '202312949', repairCategory: 'Transfer LCP / NAP / PORT' },
      files: { image1: imgBlob },
      removed: {}
    })
    assert.equal(formBody instanceof FormData, true)
    assert.equal(formBody.get('repairCategory'), 'Transfer LCP / NAP / PORT')
    assert.ok(formBody.get('image1') instanceof Blob, 'v2 Create FormData must use lowercase image1 key')
    assert.equal(formBody.has('Image1'), false)
  })

  test('buildServiceOrderPatchRequest preserves omitted images and emits deleteImage* flags when removed', () => {
    const jsonPatch = buildServiceOrderPatchRequest({
      payload: {
        id: 17309,
        createdBy: '1',
        createdDate: '2026-12-01T00:00:00',
        supportRemarks: 'Updated remarks',
        image1: 'data:image/png;base64,AAA',
        houseFrontPicture: 'https://drive.google.com/open?id=abc'
      },
      files: {},
      removed: { image1: true, image3: true }
    })
    assert.equal(jsonPatch instanceof FormData, false)
    assert.equal('id' in jsonPatch, false)
    assert.equal('createdBy' in jsonPatch, false)
    assert.equal('createdDate' in jsonPatch, false)
    assert.equal('houseFrontPicture' in jsonPatch, false, 'unchanged existing image slot must not be re-sent')
    assert.equal(jsonPatch.deleteImage1, true)
    assert.equal(jsonPatch.deleteImage3, true)
    assert.equal('deleteImage2' in jsonPatch, false)

    const replacement = new Blob(['new'], { type: 'image/jpeg' })
    replacement.name = 'sig.jpg'
    const multipartPatch = buildServiceOrderPatchRequest({
      payload: { supportRemarks: 'Replaced sig' },
      files: { clientSignature: replacement },
      removed: { image2: true }
    })
    assert.equal(multipartPatch instanceof FormData, true)
    assert.ok(multipartPatch.get('clientSignature') instanceof Blob)
    assert.equal(multipartPatch.get('deleteImage2'), 'true')
    assert.equal(multipartPatch.has('image1'), false)
  })

  test('normalizeServiceOrderImagesResponse handles fileContents, Drive URLs, and null slots', () => {
    const normalized = normalizeServiceOrderImagesResponse({
      id: 17309,
      clientSignature: { fileContents: 'AAAA', contentType: 'image/png', fileDownloadName: '17309-ClientSignature.png' },
      image1: { fileContents: 'BBBB', contentType: 'image/jpeg', fileDownloadName: '17309-Image1.jpg' },
      image2: null,
      image3: null,
      houseFrontPicture: { url: 'https://drive.google.com/open?id=1CFUAZYTOomxZcbsO5L581TayuXlTeA0y' }
    })

    assert.equal(normalized.clientSignature, 'data:image/png;base64,AAAA')
    assert.equal(normalized.image1, 'data:image/jpeg;base64,BBBB')
    assert.equal(normalized.image2, null)
    assert.equal(normalized.image3, null)
    assert.equal(normalized.houseFrontPicture, 'https://lh3.googleusercontent.com/d/1CFUAZYTOomxZcbsO5L581TayuXlTeA0y')
    assert.equal(extractServiceOrderImageUrl(normalized, 'houseFront'), normalized.houseFrontPicture)
  })

  test('resolveServiceOrderCreateAssignees prepares team and user entries for post-create assignments PUT', () => {
    const usersByEmail = new Map([['tech1@switchfiber.ph', { id: 12, email: 'tech1@switchfiber.ph' }]])
    const teamsByEmail = new Map([['office@switchfiber.ph', { id: 9, email: 'office@switchfiber.ph' }]])
    assert.deepEqual(
      resolveServiceOrderCreateAssignees({ assignedTeamId: 9, assignedEmail: 'tech1@switchfiber.ph' }, { usersByEmail, teamsByEmail }),
      [
        { assigneeType: 'TEAM', teamId: 9, isPrimary: true },
        { assigneeType: 'USER', userId: 12, isPrimary: false }
      ]
    )
  })

  test('Subscriber-to-ServiceOrder draft sanitizes into plain JSON object without FormData, id, createdBy, or sentinel dates', () => {
    const draft = mapSubscriberToServiceOrderDraft({
      radiusUser: { name: 'sub_pppoe_42', group: 'Fiber-1500', disabled: false },
      billingDetails: {
        id: 88,
        accountNo: '202600042',
        fullName: 'Elena Santos',
        contactNumber: '09171112222',
        emailAddress: 'elena@example.com',
        dateInstalled: '0001-01-01T00:00:00',
        region: 'Rizal',
        city: 'Binangonan',
        barangay: 'Calumpang',
        address: '15 Mabini St',
        plan: 'Fiber 1500',
        provider: 'SWITCH',
        connectionType: 'Fiber',
        username: 'sub_pppoe_42'
      }
    }, {
      currentUser: 'Admin User',
      currentUserEmail: 'admin@switchfiber.com'
    })

    const rawCreate = {
      ...draft,
      id: 88,
      createdBy: '1',
      createdDate: new Date('2026-12-02T02:30:00.000Z'),
      dateInstalled: '0001-01-01T00:00:00',
      assignedDate: new Date('invalid'),
      itemQuantity: '',
      serviceCharge: null,
      image1: 'data:image/jpeg;base64,/9j/4AAQ'
    }

    const sanitized = sanitizeServiceOrderCreatePayload(rawCreate)
    assert.equal(sanitized instanceof FormData, false, 'JSON Create payload must be a plain object, not FormData')
    assert.equal('id' in sanitized, false, 'id must be omitted on Create')
    assert.equal('createdBy' in sanitized, false, 'createdBy must be omitted on Create')
    assert.equal('dateInstalled' in sanitized, false, '.NET sentinel 0001-01-01 date must be omitted')
    assert.equal('assignedDate' in sanitized, false, 'invalid Date must be omitted')
    assert.equal('itemQuantity' in sanitized, false, 'empty itemQuantity must be omitted')
    assert.equal('serviceCharge' in sanitized, false, 'null serviceCharge must be omitted')
    assert.equal('image1' in sanitized, false, 'base64 data URI must be stripped from JSON Create payload')
    assert.equal(sanitized.createdDate, '2026-12-02T02:30:00.000Z')
    assert.equal(sanitized.accountNumber, '202600042')
    assert.equal(sanitized.fullName, 'Elena Santos')
    assert.equal(sanitized.visitStatus, 'Scheduled')
    assert.equal(sanitized.supportStatus, 'Pending')
  })

  test('buildServiceOrderMultipartFormData produces valid FormData for Create payloads with or without images', () => {
    const basePayload = {
      fullName: 'Ana Reyes',
      contactNumber: '09171234567',
      visitStatus: 'Scheduled',
      createdBy: '1',
      createdDate: '2026-11-27T06:20:00.000Z',
      modifiedBy: '1',
      modifiedDate: '2026-11-27T06:20:00.000Z',
      userEmail: 'admin@switchfiber.com',
      itemQuantity: '',
      serviceCharge: ''
    }
    const sanitized = sanitizeServiceOrderCreatePayload(basePayload)
    delete sanitized.id

    const formWithoutImages = buildServiceOrderMultipartFormData({
      payload: sanitized,
      files: {},
      removed: {},
      existingImages: {},
      isAuditField: (key) => ['id', 'createdby', 'createddate', 'modifiedby', 'modifieddate'].includes(key.toLowerCase())
    })

    assert.ok(formWithoutImages instanceof FormData)
    assert.equal(formWithoutImages.has('id'), false, 'Create FormData must omit id')
    assert.equal(formWithoutImages.has('createdBy'), false, 'Create FormData must omit createdBy')
    assert.equal(formWithoutImages.get('createdDate'), '2026-11-27T06:20:00.000Z')
    assert.equal(formWithoutImages.get('modifiedBy'), '1')
    assert.equal(formWithoutImages.get('modifiedDate'), '2026-11-27T06:20:00.000Z')
    assert.equal(formWithoutImages.get('fullName'), 'Ana Reyes')
    assert.equal(formWithoutImages.has('itemQuantity'), false)
    assert.equal(formWithoutImages.has('Image1'), false)

    const imgBlob = new Blob(['create-photo'], { type: 'image/jpeg' })
    imgBlob.name = 'site-photo.jpg'
    const formWithImage = buildServiceOrderMultipartFormData({
      payload: sanitized,
      files: { image1: imgBlob },
      removed: {},
      existingImages: {},
      isAuditField: (key) => ['id', 'createdby', 'createddate', 'modifiedby', 'modifieddate'].includes(key.toLowerCase())
    })

    assert.ok(formWithImage.get('Image1') instanceof Blob, 'Create FormData must attach Image1 when selected')
  })

  // Gene - Dec, 13, 2026: verify ASP.NET 400 ValidationProblem (detail + errors) maps cleanly to error.fieldErrors and error.message
  test('apiClient response interceptor flattens 400 ValidationProblem detail and fieldErrors', async () => {
    const origAdapter = apiClient.defaults.adapter
    apiClient.defaults.adapter = async (config) => {
      const err = new Error('Request failed with status code 400')
      err.config = config
      err.response = {
        status: 400,
        headers: {},
        data: {
          title: 'One or more validation errors occurred.',
          status: 400,
          detail: 'Service Order validation failed.',
          errors: {
            '$.repairCategory': ['Repair category is invalid.'],
            AccountNumber: ['Account Number is required.']
          }
        }
      }
      throw err
    }

    try {
      await assert.rejects(
        () => ServiceOrderService.createServiceOrder({}),
        (err) => {
          assert.equal(err.status, 400)
          assert.equal(err.fieldErrors?.repairCategory, 'Repair category is invalid.')
          assert.equal(err.fieldErrors?.AccountNumber, 'Account Number is required.')
          assert.match(err.message, /Service Order validation failed\./)
          assert.match(err.message, /repairCategory: Repair category is invalid\./)
          assert.equal(err.problem?.status, 400)
          return true
        }
      )
    } finally {
      apiClient.defaults.adapter = origAdapter
    }
  })
})
