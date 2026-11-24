// public/javascript/controllers/post_controller.mjs
import { CRUDController } from "./base/crud_controller.mjs";
import { Toast } from "../core/components/toast.mjs";
import { Loading } from "../core/components/loading.mjs";

export default class PostController extends CRUDController {
    static targets = [
        "postList",
        "postDetail",
        "pagination",
        "searchInput",
        "commentForm",
        "commentsList",
        "createForm",
        "editPostForm",
        "editor",
        "statusBadge",
        "statusNotice"
    ];

    connect() {
        this.entityName = "Post";
        this.baseUrl = "/api/posts";

        if (!this.postListTarget) {
            this.postListTarget = this.element.querySelector('[data-target="post.postList"]');
        }
        if (!this.paginationTarget) {
            this.paginationTarget = this.element.querySelector('[data-target="post.pagination"]');
        }
        if (!this.searchInputTarget) {
            this.searchInputTarget = this.element.querySelector('[data-target="post.searchInput"]');
        }
        if (!this.postDetailTarget) {
            this.postDetailTarget = this.element.querySelector('[data-target="post.postDetail"]');
        }
        if (!this.commentsListTarget) {
            this.commentsListTarget = this.element.querySelector('[data-target="post.commentsList"]');
        }
        if (!this.commentFormTarget) {
            this.commentFormTarget = this.element.querySelector('[data-target="post.commentForm"]');
        }
        if (!this.editorTarget) {
            this.editorTarget = this.element.querySelector('[data-target="post.editor"]');
        }

        if (this.postListTarget && this.postListTarget.children.length === 0) {
            this.currentPage = 1;
            this.showSkeleton(this.postListTarget, 'skeleton-post-card', { count: 6 });
            this.loadPosts();
            this.setupSearch();
        }

        if (this.postDetailTarget) {
            if (!this.postDetailTarget.querySelector('.placeholder-glow')) {
                this.showSkeleton(this.postDetailTarget, 'skeleton-post-detail');
            }
            this.loadPost();
            this.setupCommentForm();
        }

        const editIdEl = document.getElementById('editPostId');
        if (editIdEl) {
            this.editingPostId = editIdEl.value || null;
            if (this.editingPostId) {
                const formContainer = this.editPostFormTarget || this.element;
                this.showSkeleton(formContainer, 'skeleton-edit-form');
                return this.loadPostForEdit().finally(() => this.hideSkeleton(formContainer));
            } else {
                this.toastAndRedirect('Missing post id.', '/posts');
            }
        }
    }

    newPost() {
        const form = this.createFormTarget;
        if (form) form.reset();
        const urlInput = document.getElementById('thumbnailUrl');
        if (urlInput) urlInput.value = '';
        if (!this.quill) {
            setTimeout(() => {
                this.initQuill();
            }, 350);
        } else {
            this.quill.setContents([]);
        }
        this.setupImageUpload();
        this.setupPostTypeSwitching();
        this.setupDocumentUpload();
        // Default to 'post' type
        this._switchPostType('post');
    }

    // ─── POST TYPE SWITCHING ──────────────────────────────────────────────

    setupPostTypeSwitching() {
        if (this._typeSwitchingBound) return;
        this._typeSwitchingBound = true;

        const menu = document.getElementById('postTypeMenu');
        if (!menu) return;

        const items = menu.querySelectorAll('[data-post-type]');
        items.forEach(function (item) {
            item.addEventListener('click', function (e) {
                const type = item.dataset.postType;
                this._switchPostType(type);
                // Mark active state in dropdown
                items.forEach(function (i) { i.classList.remove('active'); });
                item.classList.add('active');
            }.bind(this));
        }.bind(this));

        // Poll option add/remove
        this._setupPollOptions();

        // Add event listener for poll option add button
        const addBtn = document.getElementById('addPollOptionBtn');
        if (addBtn && !addBtn._bound) {
            addBtn._bound = true;
            addBtn.addEventListener('click', this._addPollOption.bind(this));
        }
    }

    _setupPollOptions() {
        const container = document.getElementById('pollOptionsContainer');
        if (!container || container._pollSetupDone) return;
        container._pollSetupDone = true;

        // Update remove button visibility on existing options
        this._updatePollRemoveButtons(container);
        // Listen for input changes to update remove buttons
        container.addEventListener('input', function () {
            this._updatePollRemoveButtons(container);
        }.bind(this));
        // Remove button click delegation
        container.addEventListener('click', function (e) {
            const btn = e.target.closest('.remove-option-btn');
            if (btn) {
                const group = btn.closest('.input-group');
                if (group && container.querySelectorAll('.input-group').length > 2) {
                    group.remove();
                    this._updatePollRemoveButtons(container);
                }
            }
        }.bind(this));
    }

    _updatePollRemoveButtons(container) {
        const groups = container.querySelectorAll('.input-group');
        const showRemove = groups.length > 2;
        groups.forEach(function (g) {
            const btn = g.querySelector('.remove-option-btn');
            if (btn) btn.style.display = showRemove ? '' : 'none';
        });
    }

    _addPollOption() {
        const container = document.getElementById('pollOptionsContainer');
        if (!container) return;
        const count = container.querySelectorAll('.input-group').length + 1;
        const div = document.createElement('div');
        div.className = 'input-group mb-2';
        div.innerHTML = '<input type="text" class="form-control" name="pollOption[]" placeholder="Option ' + count + '">'
                      + '<button type="button" class="btn btn-outline-danger remove-option-btn"><i class="bi bi-x"></i></button>';
        container.appendChild(div);
        this._updatePollRemoveButtons(container);
        // Focus the new input
        const input = div.querySelector('input');
        if (input) input.focus();
    }

    _switchPostType(type) {
        const btn = document.getElementById('postTypeDropdownBtn');
        const label = document.getElementById('postTypeLabel');
        const info = document.getElementById('postTypeInfo');
        const hidden = document.getElementById('contentType');
        if (!hidden) return;

        hidden.value = type;
        if (!btn || !label || !info) return;

        const typeConfig = {
            post: { icon: 'bi-file-text', label: 'Post', info: 'Standard blog post with rich text editor' },
            poll: { icon: 'bi-bar-chart', label: 'Poll', info: 'Create a poll with multiple options' },
            event: { icon: 'bi-calendar-event', label: 'Event', info: 'Announce an event with date & time' },
            document: { icon: 'bi-file-earmark-text', label: 'Document', info: 'Upload a document file for sharing' }
        };

        const cfg = typeConfig[type] || typeConfig.post;
        btn.innerHTML = '<i class="bi ' + cfg.icon + ' me-1"></i> <span id="postTypeLabel">' + cfg.label + '</span>';
        info.textContent = cfg.info;

        const sections = ['postFields', 'pollFields', 'eventFields', 'documentFields'];
        sections.forEach(function (id) {
            const el = document.getElementById(id);
            if (el) el.style.display = (id === type + 'Fields') ? '' : 'none';
        });
    }

    initQuill() {
        const editorEl = this.element.querySelector('[data-target="post.editor"]');
        if (!editorEl) return;
        this.quill = new Quill(editorEl, {
            theme: 'snow',
            placeholder: 'Write post description here...',
            modules: {
                toolbar: {
                    container: [
                        [{ 'header': [1, 2, 3, false] }],
                        ['bold', 'italic', 'underline', 'strike'],
                        [{ 'color': [] }, { 'background': [] }],
                        [{ 'list': 'ordered' }, { 'list': 'bullet' }],
                        [{ 'align': [] }],
                        ['blockquote', 'code-block'],
                        ['link', 'image', 'video'],
                        ['clean']
                    ],
                    handlers: {
                        'image': this.quillImageHandler.bind(this)
                    }
                }
            }
        });
        this.quill.on('text-change', () => {
            const textarea = this.element.querySelector('textarea[name="content"]');
            if (textarea) textarea.value = this.quill.root.innerHTML;
        });
    }

    quillImageHandler() {
        const input = document.createElement('input');
        input.setAttribute('type', 'file');
        input.setAttribute('accept', 'image/*');
        input.click();
        input.onchange = async () => {
            const file = input.files[0];
            if (!file) return;
            const formData = new FormData();
            formData.append('image', file);
            try {
                Toast.show({ message: 'Uploading image...', type: 'info' });
                const response = await fetch('/api/upload/image', { method: 'POST', body: formData, credentials: 'include' });
                const result = await response.json();
                if (!response.ok) throw new Error(result.message);
                const range = this.quill.getSelection(true);
                this.quill.insertEmbed(range.index, 'image', result.data.url);
                Toast.show({ message: 'Image uploaded', type: 'success' });
            } catch (err) {
                Toast.show({ message: err.message, type: 'error' });
            }
        };
    }

    setupImageUpload() {
        const input = document.getElementById('thumbnailUpload');
        if (!input || input._uploadBound) return;
        input._uploadBound = true;
        const dropZone = document.getElementById('dropZone');
        const preview = document.getElementById('thumbnailPreview');
        const previewImg = document.getElementById('thumbnailPreviewImg');
        const overlay = document.getElementById('thumbnailOverlay');
        const progressWrap = document.getElementById('thumbnailProgress');
        const progressBar = document.getElementById('thumbnailProgressBar');
        const errorWrap = document.getElementById('thumbnailError');
        const errorText = document.getElementById('thumbnailErrorText');
        const urlInput = document.getElementById('thumbnailUrl');
        const showState = (state) => {
            dropZone.style.display = state === 'drop' ? '' : 'none';
            progressWrap.style.display = state === 'progress' ? 'block' : 'none';
            preview.style.display = state === 'preview' ? 'block' : 'none';
            errorWrap.style.display = state === 'error' ? 'block' : 'none';
        };
        const reset = () => {
            urlInput.value = '';
            input.value = '';
            progressBar.style.width = '0%';
            showState('drop');
        };
        preview.addEventListener('mouseenter', () => overlay.style.opacity = '1');
        preview.addEventListener('mouseleave', () => overlay.style.opacity = '0');
        document.getElementById('thumbnailDeleteBtn').addEventListener('click', reset);
        document.getElementById('thumbnailCancelBtn').addEventListener('click', reset);
        dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.style.borderColor = '#0d6efd'; });
        dropZone.addEventListener('dragleave', () => dropZone.style.borderColor = '#ccc');
        dropZone.addEventListener('drop', e => {
            e.preventDefault();
            dropZone.style.borderColor = '#ccc';
            if (e.dataTransfer.files[0]) doUpload(e.dataTransfer.files[0]);
        });
        dropZone.addEventListener('click', () => input.click());
        input.addEventListener('change', e => { if (e.target.files[0]) doUpload(e.target.files[0]); });
        const doUpload = async (file) => {
            showState('progress');
            progressBar.style.width = '0%';
            let pct = 0;
            const iv = setInterval(() => {
                pct = Math.min(pct + 8, 85);
                progressBar.style.width = pct + '%';
            }, 150);
            const formData = new FormData();
            formData.append('thumbnail', file);
            try {
                const response = await fetch('/api/upload/thumbnail', { method: 'POST', body: formData, credentials: 'include' });
                const result = await response.json();
                clearInterval(iv);
                if (!response.ok) throw new Error(result.message);
                progressBar.style.width = '100%';
                const transformations = (result.data && result.data.transformations) || {
                    original: result.data.url,
                    thumbnail: result.data.url,
                    medium: result.data.url
                };
                urlInput.value = JSON.stringify(transformations);
                previewImg.src = transformations.medium || transformations.original || result.data.url;
                setTimeout(() => showState('preview'), 400);
                Toast.show({ message: 'Thumbnail uploaded', type: 'success' });
            } catch (err) {
                clearInterval(iv);
                errorText.textContent = err.message || 'Upload failed.';
                showState('error');
            }
        };
    }

    setupDocumentUpload() {
        const input = document.getElementById('documentUpload');
        if (!input || input._uploadBound) return;
        input._uploadBound = true;
        const dropZone = document.getElementById('documentDropZone');
        const progressWrap = document.getElementById('documentProgress');
        const progressBar = document.getElementById('documentProgressBar');
        const progressLabel = document.getElementById('documentProgressLabel');
        const fileInfo = document.getElementById('documentFileInfo');
        const fileName = document.getElementById('documentFileName');
        const fileSize = document.getElementById('documentFileSize');
        const errorWrap = document.getElementById('documentError');
        const errorText = document.getElementById('documentErrorText');
        const urlInput = document.getElementById('documentUrl');
        const nameInput = document.getElementById('documentOriginalName');
        const removeBtn = document.getElementById('documentRemoveBtn');
        const cancelBtn = document.getElementById('documentCancelBtn');

        const showState = (state) => {
            dropZone.style.display = state === 'drop' ? '' : 'none';
            progressWrap.style.display = state === 'progress' ? 'block' : 'none';
            fileInfo.style.display = state === 'file' ? 'flex' : 'none';
            errorWrap.style.display = state === 'error' ? 'block' : 'none';
        };

        const reset = () => {
            urlInput.value = '';
            nameInput.value = '';
            input.value = '';
            progressBar.style.width = '0%';
            showState('drop');
        };

        removeBtn.addEventListener('click', reset);
        cancelBtn.addEventListener('click', reset);

        dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.style.borderColor = '#0d6efd'; });
        dropZone.addEventListener('dragleave', () => dropZone.style.borderColor = '#ccc');
        dropZone.addEventListener('drop', e => {
            e.preventDefault();
            dropZone.style.borderColor = '#ccc';
            if (e.dataTransfer.files[0]) doUpload(e.dataTransfer.files[0]);
        });
        dropZone.addEventListener('click', () => input.click());
        input.addEventListener('change', e => { if (e.target.files[0]) doUpload(e.target.files[0]); });

        const doUpload = async (file) => {
            // Validate file size (10MB)
            if (file.size > 10 * 1024 * 1024) {
                errorText.textContent = 'File is too large. Maximum size is 10MB.';
                showState('error');
                return;
            }

            showState('progress');
            progressBar.style.width = '0%';
            progressLabel.textContent = 'Uploading ' + file.name + '...';
            let pct = 0;
            const iv = setInterval(() => {
                pct = Math.min(pct + 10, 85);
                progressBar.style.width = pct + '%';
            }, 150);

            const formData = new FormData();
            formData.append('document', file);
            try {
                const response = await fetch('/api/upload/document', { method: 'POST', body: formData, credentials: 'include' });
                const result = await response.json();
                clearInterval(iv);
                if (!response.ok) throw new Error(result.message);
                progressBar.style.width = '100%';
                progressLabel.textContent = 'Upload complete!';

                urlInput.value = result.data.url;
                nameInput.value = result.data.originalName || file.name;
                fileName.textContent = result.data.originalName || file.name;
                fileSize.textContent = this._formatFileSize(result.data.size || file.size);

                setTimeout(() => showState('file'), 400);
                Toast.show({ message: 'Document uploaded', type: 'success' });
            } catch (err) {
                clearInterval(iv);
                errorText.textContent = err.message || 'Upload failed.';
                showState('error');
            }
        };
    }

    _formatFileSize(bytes) {
        if (!bytes) return '';
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / 1048576).toFixed(1) + ' MB';
    }
    async submitPost() {
        if (this.editingPostId) return this.submitEditPost();
        return this.submitNewPost();
    }

    async submitNewPost() {
        const contentType = document.getElementById('contentType')?.value || 'post';
        let title = '';
        let content = '';
        let thumbnail = null;

        // Collect fields based on content type
        if (contentType === 'post') {
            title = this.element.querySelector('input[name="title"]').value.trim();
            const thumbnailRaw = document.getElementById('thumbnailUrl')?.value.trim() || null;
            if (this.quill && this.quill.getText().trim().length > 0) {
                content = this.quill.root.innerHTML;
            }
            if (!title || !content) {
                Toast.show({ message: 'Title and description are required', type: 'error' });
                return;
            }
            if (thumbnailRaw) {
                try { thumbnail = JSON.parse(thumbnailRaw); } catch (e) { thumbnail = thumbnailRaw; }
            }
        } else if (contentType === 'poll') {
            title = document.getElementById('pollQuestion')?.value.trim();
            if (!title) {
                Toast.show({ message: 'Poll question is required', type: 'error' });
                return;
            }
            const optionInputs = document.querySelectorAll('input[name="pollOption[]"]');
            const options = [];
            optionInputs.forEach(function (inp) {
                const val = inp.value.trim();
                if (val) options.push(val);
            });
            if (options.length < 2) {
                Toast.show({ message: 'At least 2 poll options are required', type: 'error' });
                return;
            }
            content = JSON.stringify({ options: options });
        } else if (contentType === 'event') {
            title = document.getElementById('eventTitle')?.value.trim();
            const description = document.getElementById('eventDescription')?.value.trim() || '';
            const startDate = document.getElementById('eventStartDate')?.value;
            const endDate = document.getElementById('eventEndDate')?.value;
            if (!title) {
                Toast.show({ message: 'Event title is required', type: 'error' });
                return;
            }
            if (!startDate) {
                Toast.show({ message: 'Start date & time is required', type: 'error' });
                return;
            }
            if (!endDate) {
                Toast.show({ message: 'End date & time is required', type: 'error' });
                return;
            }
            if (new Date(endDate) <= new Date(startDate)) {
                Toast.show({ message: 'End date must be after start date', type: 'error' });
                return;
            }
            content = JSON.stringify({ description: description, startDate: startDate, endDate: endDate });
        } else if (contentType === 'document') {
            title = document.getElementById('documentTitle')?.value.trim();
            const documentUrl = document.getElementById('documentUrl')?.value.trim();
            const originalName = document.getElementById('documentOriginalName')?.value.trim() || '';
            if (!title) {
                Toast.show({ message: 'Document title is required', type: 'error' });
                return;
            }
            if (!documentUrl) {
                Toast.show({ message: 'Please upload a document file', type: 'error' });
                return;
            }
            content = JSON.stringify({ fileUrl: documentUrl, originalName: originalName });
        }

        try {
            Loading.show(this.createFormTarget, 'spinner');
            const response = await fetch('/api/posts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title: title, content: content, thumbnail: thumbnail, contentType: contentType }),
                credentials: 'include'
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message);
            Toast.show({ message: 'Post created successfully! Pending admin review.', type: 'success' });
            if (this.postListTarget) {
                this.loadPosts(1, this.currentSearch || '');
            } else {
                window.location.href = '/posts';
            }
        } catch (err) {
            Toast.show({ message: err.message, type: 'error' });
        } finally {
            Loading.hide(this.createFormTarget);
        }
    }

    _readThumbnailInput() {
        const raw = document.getElementById('thumbnailUrl')?.value?.trim();
        if (!raw) return null;
        try { return JSON.parse(raw); } catch (e) { return raw; }
    }

    async submitEditPost() {
        if (!this.editingPostId) {
            Toast.show({ message: 'Missing post id.', type: 'error' });
            return;
        }
        const type = (this._editingPost && this._editingPost.content_type) || 'post';
        let title = '';
        let content = '';
        let thumbnail = null;

        if (type === 'post') {
            title = this.element.querySelector('input[name="title"]').value.trim();
            thumbnail = this._readThumbnailInput();
            if (this.quill && this.quill.getText().trim().length > 0) {
                content = this.quill.root.innerHTML;
            }
            if (!title || !content) {
                Toast.show({ message: 'Title and description are required', type: 'error' });
                return;
            }
        } else if (type === 'poll') {
            title = document.getElementById('pollQuestion')?.value.trim();
            if (!title) {
                Toast.show({ message: 'Poll question is required', type: 'error' });
                return;
            }
            const optionInputs = document.querySelectorAll('input[name="pollOption[]"]');
            const options = [];
            optionInputs.forEach(function (inp) {
                const val = inp.value.trim();
                if (val) options.push(val);
            });
            if (options.length < 2) {
                Toast.show({ message: 'At least 2 poll options are required', type: 'error' });
                return;
            }
            content = JSON.stringify({ options: options });
        } else if (type === 'event') {
            title = document.getElementById('eventTitle')?.value.trim();
            const description = document.getElementById('eventDescription')?.value.trim() || '';
            const startDate = document.getElementById('eventStartDate')?.value;
            const endDate = document.getElementById('eventEndDate')?.value;
            if (!title) {
                Toast.show({ message: 'Event title is required', type: 'error' });
                return;
            }
            if (!startDate) {
                Toast.show({ message: 'Start date & time is required', type: 'error' });
                return;
            }
            if (!endDate) {
                Toast.show({ message: 'End date & time is required', type: 'error' });
                return;
            }
            if (new Date(endDate) <= new Date(startDate)) {
                Toast.show({ message: 'End date must be after start date', type: 'error' });
                return;
            }
            content = JSON.stringify({ description: description, startDate: startDate, endDate: endDate });
        } else if (type === 'document') {
            title = document.getElementById('documentTitle')?.value.trim();
            const documentUrl = document.getElementById('documentUrl')?.value.trim();
            const originalName = document.getElementById('documentOriginalName')?.value.trim() || '';
            if (!title) {
                Toast.show({ message: 'Document title is required', type: 'error' });
                return;
            }
            if (!documentUrl) {
                Toast.show({ message: 'Please upload a document file', type: 'error' });
                return;
            }
            content = JSON.stringify({ fileUrl: documentUrl, originalName: originalName });
        }

        try {
            Loading.show(this.createFormTarget, 'spinner');
            const response = await fetch('/api/posts/' + encodeURIComponent(this.editingPostId), {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, content, thumbnail: thumbnail || null }),
                credentials: 'include'
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message);
            Toast.show({ message: 'Post updated.', type: 'success' });
            const updated = result.data && result.data.post;
            const dest = updated && updated.slug ? '/posts/' + encodeURIComponent(updated.slug) : '/posts';
            setTimeout(() => { window.location.href = dest; }, 600);
        } catch (err) {
            Toast.show({ message: err.message, type: 'error' });
        } finally {
            Loading.hide(this.createFormTarget);
        }
    }

    async deletePost() {
        if (!this.editingPostId) return;
        if (!window.confirm('Delete this post? This cannot be undone.')) return;
        try {
            Loading.show(this.createFormTarget, 'spinner');
            const response = await fetch('/api/posts/' + encodeURIComponent(this.editingPostId), {
                method: 'DELETE',
                credentials: 'include'
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message);
            Toast.show({ message: 'Post deleted.', type: 'success' });
            setTimeout(() => { window.location.href = '/posts'; }, 600);
        } catch (err) {
            Toast.show({ message: err.message, type: 'error' });
        } finally {
            Loading.hide(this.createFormTarget);
        }
    }

    editPost() {
        if (this._editingPost && this._editingPost.content_type && this._editingPost.content_type !== 'post') {
            // non-post types don't use quill/thumbnail upload
            return;
        }
        const urlInput = document.getElementById('thumbnailUrl');
        if (urlInput) urlInput.value = '';
        if (!this.quill) {
            setTimeout(() => {
                this.initQuill();
                if (this._editingPost) this.populateEditor(this._editingPost);
            }, 350);
        } else if (this._editingPost) {
            this.populateEditor(this._editingPost);
        }
        this.setupImageUpload();
    }

    async loadPostForEdit() {
        if (!this.editingPostId) {
            this.toastAndRedirect('Missing post id.', '/posts');
            return;
        }

        try {
            const response = await fetch(
                this.baseUrl + '/admin/' + encodeURIComponent(this.editingPostId),
                { credentials: 'include' }
            );
            const result = await response.json();
            if (!response.ok || !result?.data?.post) {
                throw new Error(result.message || 'Failed to load post.');
            }

            const post = result.data.post;
            this.editingPostId = post.id;
            this._editingPost = post;
            this._setupEditFieldsForType(post);
            this.populateForm(post);
            this.renderStatusBadge(post);
        } catch (err) {
            Toast.show({ message: err.message, type: 'error' });
            setTimeout(() => { window.location.href = '/posts'; }, 1200);
        }
    }

    _setupEditFieldsForType(post) {
        const type = post.content_type || 'post';
        const hidden = document.getElementById('contentType');
        if (hidden) hidden.value = type;

        const sections = ['postFields', 'pollFields', 'eventFields', 'documentFields'];
        sections.forEach(function (id) {
            const el = document.getElementById(id);
            if (el) el.style.display = (id === type + 'Fields') ? '' : 'none';
        });

        if (type === 'post') {
            if (!this.quill) {
                setTimeout(() => {
                    this.initQuill();
                    this.populateEditor(post);
                }, 350);
            } else {
                this.populateEditor(post);
            }
            this.setupImageUpload();
        } else if (type === 'poll') {
            this._populatePollFieldsForEdit(post);
            this.setupPostTypeSwitching(); // wires add/remove option buttons only (no dropdown exists, so the menu lookup just no-ops)
        } else if (type === 'event') {
            // fields filled directly in populateForm()
        } else if (type === 'document') {
            this.setupDocumentUpload();
        }
    }

    _populatePollFieldsForEdit(post) {
        let pollData = null;
        try { pollData = JSON.parse(post.content); } catch (e) { pollData = null; }
        const options = (pollData && pollData.options) || ['', ''];

        const container = document.getElementById('pollOptionsContainer');
        if (!container) return;
        container.innerHTML = '';
        options.forEach(function (val, idx) {
            const div = document.createElement('div');
            div.className = 'input-group mb-2';
            div.innerHTML = '<input type="text" class="form-control" name="pollOption[]" placeholder="Option ' + (idx + 1) + '" value="' + this.escapeHtml(val) + '">'
                + '<button type="button" class="btn btn-outline-danger remove-option-btn"><i class="bi bi-x"></i></button>';
            container.appendChild(div);
        }.bind(this));
        this._updatePollRemoveButtons(container);
        container._pollSetupDone = false;
        this._setupPollOptions();
    }

    _currentUserId() {
        try {
            const meta = document.querySelector('meta[name="user-id"]');
            if (meta) return meta.getAttribute('content');
            if (window.currentUser && window.currentUser.id) return window.currentUser.id;
        } catch (e) { }
        return '';
    }

    populateForm(post) {
        const type = post.content_type || 'post';

        if (type === 'post') {
            const titleInput = this.element.querySelector('input[name="title"]');
            if (titleInput) titleInput.value = post.title || '';
            const urlInput = document.getElementById('thumbnailUrl');
            if (urlInput) {
                if (post.thumbnail && typeof post.thumbnail === 'object') {
                    urlInput.value = JSON.stringify(post.thumbnail);
                } else if (typeof post.thumbnail === 'string') {
                    urlInput.value = post.thumbnail;
                } else {
                    urlInput.value = '';
                }
            }
            const preview = document.getElementById('thumbnailPreview');
            const previewImg = document.getElementById('thumbnailPreviewImg');
            const dropZone = document.getElementById('dropZone');
            if (preview && previewImg) {
                const url = this.getThumbnailUrl(post);
                if (url) {
                    previewImg.src = url;
                    preview.style.display = 'block';
                    if (dropZone) dropZone.style.display = 'none';
                } else if (dropZone) {
                    dropZone.style.display = '';
                    preview.style.display = 'none';
                }
            }
        } else if (type === 'poll') {
            let pollData = null;
            try { pollData = JSON.parse(post.content); } catch (e) { pollData = null; }
            const q = document.getElementById('pollQuestion');
            if (q) q.value = post.title || '';
            // options are filled by _populatePollFieldsForEdit, called separately
        } else if (type === 'event') {
            let eventData = null;
            try { eventData = JSON.parse(post.content); } catch (e) { eventData = null; }
            const titleEl = document.getElementById('eventTitle');
            if (titleEl) titleEl.value = post.title || '';
            const descEl = document.getElementById('eventDescription');
            if (descEl) descEl.value = (eventData && eventData.description) || '';
            const startEl = document.getElementById('eventStartDate');
            if (startEl && eventData && eventData.startDate) startEl.value = this._toDatetimeLocal(eventData.startDate);
            const endEl = document.getElementById('eventEndDate');
            if (endEl && eventData && eventData.endDate) endEl.value = this._toDatetimeLocal(eventData.endDate);
        } else if (type === 'document') {
            let docData = null;
            try { docData = JSON.parse(post.content); } catch (e) { docData = null; }
            const titleEl = document.getElementById('documentTitle');
            if (titleEl) titleEl.value = post.title || '';
            const urlInput = document.getElementById('documentUrl');
            const nameInput = document.getElementById('documentOriginalName');
            if (docData) {
                if (urlInput) urlInput.value = docData.fileUrl || '';
                if (nameInput) nameInput.value = docData.originalName || '';
                const fileInfo = document.getElementById('documentFileInfo');
                const fileName = document.getElementById('documentFileName');
                const dropZone = document.getElementById('documentDropZone');
                if (fileInfo && fileName && docData.originalName) {
                    fileName.textContent = docData.originalName;
                    fileInfo.style.display = 'flex';
                    if (dropZone) dropZone.style.display = 'none';
                }
            }
        }
    }

    _toDatetimeLocal(isoString) {
        const d = new Date(isoString);
        if (isNaN(d.getTime())) return '';
        const pad = function (n) { return String(n).padStart(2, '0'); };
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    }

    populateEditor(post) {
        if (!this.quill) return;
        try {
            this.quill.clipboard.dangerouslyPasteHTML(post.content || '');
        } catch (e) {
            this.quill.setText((post.content || '').replace(/<[^>]+>/g, ''));
        }
        const textarea = this.element.querySelector('textarea[name="content"]');
        if (textarea) textarea.value = this.quill.root.innerHTML;
    }

    renderStatusBadge(post) {
        const badge = this.element.querySelector('[data-target="post.statusBadge"]');
        if (badge) {
            badge.textContent = post.status || 'pending';
            badge.className = 'badge ' + this.statusBgClass(post.status);
        }
        const notice = this.element.querySelector('[data-target="post.statusNotice"]');
        if (notice) {
            if (post.status === 'reject' && post.rejectReason) {
                notice.className = 'alert alert-danger mb-3';
                notice.innerHTML = '<strong>Rejected:</strong> ' + this.escapeHtml(post.rejectReason) + '<br><small>Edit and save to resubmit for review.</small>';
                notice.classList.remove('d-none');
            } else if (post.status === 'pending') {
                notice.className = 'alert alert-warning mb-3';
                notice.innerHTML = '<strong>Pending review.</strong> This post is waiting for an admin to approve it.';
                notice.classList.remove('d-none');
            } else {
                notice.classList.add('d-none');
            }
        }
    }

    statusBgClass(status) {
        switch (status) {
            case 'pending': return 'bg-warning text-dark';
            case 'reject': return 'bg-danger';
            case 'delete': return 'bg-secondary';
            default: return 'bg-success';
        }
    }

    toastAndRedirect(message, url) {
        Toast.show({ message, type: 'warning' });
        setTimeout(() => { window.location.href = url; }, 1200);
    }

    async loadPosts(page, search) {
        page = page || 1;
        search = search || '';
        try {
            if (page === 1 && !search) {
                this.showSkeleton(this.postListTarget, 'skeleton-post-card', { count: 6 });
            } else {
                Loading.show(this.postListTarget, "spinner");
            }
            let url = this.baseUrl + '?page=' + page + '&limit=9';
            if (search) url += '&search=' + encodeURIComponent(search);
            const response = await fetch(url, { credentials: "include" });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message);
            this.hideSkeleton(this.postListTarget);
            this.renderPosts(result.data.posts);
            this.renderPagination(result.data.pagination, search);
            this.currentPage = page;
            this.currentSearch = search;
        } catch (err) {
            Toast.show({ message: err.message, type: "error" });
            this.hideSkeleton(this.postListTarget);
            this.postListTarget.innerHTML = '<div class="alert alert-danger">Failed to load posts: ' + err.message + '</div>';
        } finally {
            Loading.hide(this.postListTarget);
        }
    }

    getThumbnailUrl(post) {
        if (!post || !post.thumbnail) return null;
        if (typeof post.thumbnail === 'string') return post.thumbnail;
        if (typeof post.thumbnail === 'object') {
            return post.thumbnail.thumbnail || post.thumbnail.medium || post.thumbnail.original || null;
        }
        return null;
    }

    getThumbnailObject(post) {
        if (!post || !post.thumbnail) return null;
        if (typeof post.thumbnail === 'object') return post.thumbnail;
        return null;
    }

    renderPosts(posts) {
        if (!posts.length) {
            this.postListTarget.innerHTML = '<div class="col-12 text-center py-5"><p class="text-muted">No posts found.</p></div>';
            return;
        }
        var html = posts.map(function (post) {
            var self = this;
            var thumbUrl = self.getThumbnailUrl(post);
            var thumbHtml = thumbUrl
                ? '<div class="post-thumb-wrap"><img src="' + self.escapeHtml(thumbUrl) + '" class="post-thumb-img" alt="' + self.escapeHtml(post.title) + '" loading="lazy"></div>'
                : '<div class="post-thumb-wrap post-thumb-empty"><i class="bi bi-image fs-1 text-secondary"></i></div>';
            var rawName = (post.authorName || 'U').trim();
            var initials = rawName.split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return (w[0] || '').toUpperCase(); }).join('') || 'U';
            var profileHref = post.authorId ? '/' + encodeURIComponent(post.authorId) : (post.studentId ? '/' + encodeURIComponent(post.studentId) : '#');
            var statusBadge = (post.status && post.status !== 'publish') ? '<span class="badge bg-' + self.statusColor(post.status) + ' ms-2">' + self.escapeHtml(post.status) + '</span>' : '';
            var createdAt = post.createdAt ? new Date(post.createdAt).toLocaleDateString() : '';
            return '<div class="col-md-4 mb-4">' +
                '<a href="/posts/' + encodeURIComponent(post.slug) + '" class="text-decoration-none text-dark post-card-link">' +
                '<div class="card border-0 h-100 shadow-sm post-card">' +
                thumbHtml +
                '<div class="card-body">' +
                '<h5 class="card-title">' + self.escapeHtml(post.title) + ' ' + statusBadge + '</h5>' +
                '<div class="d-flex align-items-center text-muted small mt-2">' +
                '<a href="' + self.escapeHtml(profileHref) + '" class="post-author-link d-flex align-items-center gap-2 text-decoration-none text-muted" onclick="event.stopPropagation();">' +
                '<span class="rounded-circle bg-primary bg-opacity-10 d-flex align-items-center justify-content-center text-primary fw-medium post-author-avatar">' + self.escapeHtml(initials) + '</span>' +
                '<span class="text-truncate" style="max-width: 140px;">' + self.escapeHtml(post.authorName || 'Unknown') + '</span>' +
                '<span class="mx-1">&middot;</span>' +
                '<span class="text-muted small">' + self.escapeHtml(createdAt) + '</span>' +
                '</a>' +
                '</div>' +
                '</div>' +
                '</div>' +
                '</a>' +
                '</div>';
        }.bind(this)).join('');
        this.postListTarget.innerHTML = '<div class="row">' + html + '</div>';
    }

    statusColor(status) {
        switch (status) {
            case 'pending': return 'warning text-dark';
            case 'reject': return 'danger';
            case 'delete': return 'secondary';
            default: return 'success';
        }
    }

    renderPagination(pagination, search) {
        if (!this.hasPaginationTarget) return;
        if (pagination.pages <= 1) { this.paginationTarget.innerHTML = ""; return; }
        var html = '<ul class="pagination justify-content-center">';
        if (pagination.page > 1) {
            html += '<li class="page-item"><a class="page-link" href="#" data-page="' + (pagination.page - 1) + '">Previous</a></li>';
        } else {
            html += '<li class="page-item disabled"><span class="page-link">Previous</span></li>';
        }
        for (var i = 1; i <= pagination.pages; i++) {
            if (i === pagination.page) {
                html += '<li class="page-item active"><span class="page-link">' + i + '</span></li>';
            } else {
                html += '<li class="page-item"><a class="page-link" href="#" data-page="' + i + '">' + i + '</a></li>';
            }
        }
        if (pagination.page < pagination.pages) {
            html += '<li class="page-item"><a class="page-link" href="#" data-page="' + (pagination.page + 1) + '">Next</a></li>';
        } else {
            html += '<li class="page-item disabled"><span class="page-link">Next</span></li>';
        }
        html += '</ul>';
        this.paginationTarget.innerHTML = html;
        this.paginationTarget.querySelectorAll("a.page-link").forEach(function (link) {
            link.addEventListener("click", function (e) {
                e.preventDefault();
                var page = parseInt(link.dataset.page);
                if (page) this.loadPosts(page, this.currentSearch);
            }.bind(this));
        }.bind(this));
    }

    setupSearch() {
        if (!this.hasSearchInputTarget) return;
        var timeout;
        this.searchInputTarget.addEventListener("input", function (e) {
            clearTimeout(timeout);
            timeout = setTimeout(function () {
                this.loadPosts(1, e.target.value);
            }.bind(this), 500);
        }.bind(this));
    }

    async loadPost() {
        var slug = window.location.pathname.split("/").pop();
        if (!slug) return;
        try {
            var hasPlaceholder = this.postDetailTarget.querySelector('.placeholder-glow');
            if (!hasPlaceholder) {
                this.showSkeleton(this.postDetailTarget, 'skeleton-post-detail');
            }
            var response = await fetch(this.baseUrl + '/' + slug, { credentials: "include" });
            var result = await response.json();
            if (!response.ok) throw new Error(result.message);
            this.hideSkeleton(this.postDetailTarget);
            this.renderPost(result.data.post);
            if (this.hasCommentsListTarget) {
                this.showSkeleton(this.commentsListTarget, 'skeleton-comments', { count: 3 });
                this.loadComments(result.data.post.id);
            }
        } catch (err) {
            Toast.show({ message: err.message, type: "error" });
            this.hideSkeleton(this.postDetailTarget);
            this.postDetailTarget.innerHTML = '<div class="alert alert-danger">Post not found.</div>';
        }
    }

    renderPost(post) {
        this.recordView(post);
        this.loadReactions(post);
        if (post.content_type === 'poll') {
            this.loadPollResults(post);
        }

        var postMeta = this.element.querySelector('[data-target="post.postMeta"]');
        if (postMeta) postMeta.classList.remove('d-none');

        var postIdMeta = this.element.querySelector('[data-target="post.postId"]');
        if (postIdMeta) postIdMeta.setAttribute('content', post.id);

        var commentCountEl = this.element.querySelector('[data-target="post.commentCount"]');
        if (commentCountEl) commentCountEl.textContent = post.commentCount || 0;

        var initials = (post.authorName || 'U').split(' ').slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
        var publishedDate = new Date(post.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
        var wasEdited = post.updatedAt && post.updatedAt !== post.createdAt;

        var contentType = post.content_type || 'post';

        var statusBlock = '';
        if (post.status && post.status !== 'publish') {
            var cls = this.statusColor(post.status);
            statusBlock = '<div class="alert alert-' + cls + ' mt-3 py-2" role="alert">' + this.escapeHtml(post.status === 'reject' ? 'Rejected' : 'Pending review') + (post.rejectReason ? '<div class="small mt-1"><strong>Reason:</strong> ' + this.escapeHtml(post.rejectReason) + '</div>' : '') + '</div>';
        }

        // Build the content body based on content type
        var contentBody = '';
        var heroImg = '';

        if (contentType === 'post') {
            // Standard post with thumbnail and rich text
            var thumbObj = this.getThumbnailObject(post);
            var mobileUrl = (thumbObj && (thumbObj.medium || thumbObj.original)) || null;
            var fallbackUrl = (typeof post.thumbnail === 'string') ? post.thumbnail : mobileUrl;
            if (fallbackUrl) {
                var m = (thumbObj && thumbObj.medium) ? thumbObj.medium : fallbackUrl;
                var o = (thumbObj && thumbObj.original) ? thumbObj.original : fallbackUrl;
                heroImg = '<picture><source media="(max-width: 768px)" srcset="' + this.escapeHtml(m) + '"><img src="' + this.escapeHtml(o) + '" class="post-hero-img" alt="' + this.escapeHtml(post.title) + '" loading="eager" decoding="async"></picture>';
            }
            contentBody = '<div class="post-content" style="font-size:15px;line-height:1.8">' + post.content + '</div>';
        } else if (contentType === 'poll') {
            // Poll: render as interactive quiz
            var pollData = null;
            try { pollData = JSON.parse(post.content); } catch (e) {}
            var optionsHtml = '';
            var numOptions = (pollData && pollData.options && pollData.options.length) || 0;
            var inputName = 'poll_' + post.id;
            for (var i = 0; i < numOptions; i++) {
                var opt = this.escapeHtml(pollData.options[i]);
                optionsHtml += '<div class="poll-option mb-2" data-poll-option="' + i + '">' +
                    '<label class="position-relative d-flex align-items-center p-3 rounded-3 border poll-option-btn overflow-hidden" style="transition:all .15s;cursor:pointer;">' +
                    '<div class="poll-option-bar position-absolute rounded-2" style="top:6px;bottom:6px;left:6px;width:0%;background:rgba(13,110,253,0.15);z-index:0;transition:width .4s ease;"></div>' +
                    '<input type="radio" name="' + inputName + '" class="form-check-input poll-option-radio me-3 mt-0 position-relative" style="cursor:pointer;z-index:1;" data-action="click->post#castPollVote" data-index="' + i + '">' +
                    '<span class="poll-option-text flex-grow-1 position-relative" style="z-index:1;">' + opt + '</span>' +
                    '<span class="poll-option-pct small text-muted ms-2 position-relative" style="min-width:36px;text-align:right;display:none;z-index:1;"></span>' +
                    '</label>' +
                    '</div>';
            }
            contentBody = '<div class="poll-container mb-3" data-post-id="' + post.id + '" data-poll-voted="false">' +
                '<div class="card border-0 bg-light p-4 rounded-4">' +
                '<h5 class="fw-semibold mb-3" style="font-size:17px;">' + this.escapeHtml(post.title) + '</h5>' +
                '<div class="poll-options">' + optionsHtml + '</div>' +
                '<div class="mt-3 text-center"><small class="text-muted poll-vote-count">0 votes</small></div>' +
                '</div>' +
                '</div>';
        } else if (contentType === 'event') {
            // Event: render as event details card
            var eventData = null;
            try { eventData = JSON.parse(post.content); } catch (e) {}
            var eventDesc = '';
            var startStr = '';
            var endStr = '';
            if (eventData) {
                eventDesc = eventData.description ? '<p class="mb-3" style="font-size:15px;line-height:1.8">' + this.escapeHtml(eventData.description) + '</p>' : '';
                startStr = eventData.startDate ? new Date(eventData.startDate).toLocaleString('en-US', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
                endStr = eventData.endDate ? new Date(eventData.endDate).toLocaleString('en-US', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
            }
            contentBody = '<div class="event-container">' +
                '<div class="card border-0 bg-light p-4 rounded-4 mb-3">' +
                '<h5 class="fw-semibold mb-0" style="font-size:17px;">' + this.escapeHtml(post.title) + '</h5>' +
                eventDesc +
                '<div class="row g-3 mb-3">' +
                (startStr ? '<div class="col-md-6"><div class="card border-0 shadow-sm p-3 rounded-3 h-100"><div class="d-flex align-items-center gap-2"><i class="bi bi-play-circle-fill text-success"></i><span class="fw-medium small">Start</span></div><div class="fw-semibold mt-1" style="font-size:15px;">' + startStr + '</div></div></div>' : '') +
                (endStr ? '<div class="col-md-6"><div class="card border-0 shadow-sm p-3 rounded-3 h-100"><div class="d-flex align-items-center gap-2"><i class="bi bi-stop-circle-fill text-danger"></i><span class="fw-medium small">End</span></div><div class="fw-semibold mt-1" style="font-size:15px;">' + endStr + '</div></div></div>' : '') +
                '</div>' +
                '</div>' +
                '</div>';
        } else if (contentType === 'document') {
            // Document: render as file download card
            var docData = null;
            try { docData = JSON.parse(post.content); } catch (e) {}
            var docUrl = docData ? docData.fileUrl : '';
            var docName = docData ? docData.originalName : 'Document';
            var isPdf = docName.toLowerCase().endsWith('.pdf');
            var iconClass = isPdf ? 'bi-file-earmark-pdf-fill text-danger' : 'bi-file-earmark-text-fill text-primary';

            // Cloudinary raw URLs use /raw/upload/ which may force download.
            // For inline iframe display, replace /raw/upload/ with /image/upload/
            // so Cloudinary serves the PDF as an image resource (inline).
            var inlineUrl = docUrl;
            if (docUrl && docUrl.indexOf('/raw/upload/') !== -1) {
                inlineUrl = docUrl.replace('/raw/upload/', '/image/upload/');
            }

            contentBody = '<div class="document-container">' +
                '<div class="card border-0 bg-light p-4 rounded-4 mb-3">' +
                '<h5 class="fw-semibold mb-3" style="font-size:17px;">' + this.escapeHtml(post.title) + '</h5>' +
                '<div class="card border-0 shadow-sm p-4 rounded-3 mb-3">' +
                '<div class="d-flex align-items-center">' +
                '<i class="bi ' + iconClass + ' fs-1 me-3"></i>' +
                '<div class="flex-grow-1 min-w-0">' +
                '<h6 class="fw-semibold mb-1 text-truncate">' + this.escapeHtml(docName) + '</h6>' +
                '<small class="text-muted">' + (isPdf ? 'PDF Document' : 'Document') + '</small>' +
                '</div>' +
                // Download button uses the original raw URL (triggers download from Cloudinary)
                '<a href="' + this.escapeHtml(docUrl) + '" target="_blank" class="btn btn-primary btn-sm rounded-pill px-3"><i class="bi bi-download me-1"></i> Download</a>' +
                '</div>' +
                '</div>' +
                // Iframe uses the transformed inline URL so PDF displays in-page
                //(isPdf ? '<div class="mt-3"><iframe src="' + this.escapeHtml(inlineUrl) + '" class="w-100 border rounded-3" style="height:600px;" allowfullscreen></iframe></div>' : '') +
                '</div>' +
                '</div>';
        }

        var html = '<article>' +
            (contentType === 'post' ? '<div class="post-hero-wrap mb-4">' + heroImg + '</div>' : '') +
            statusBlock +
            (contentType === 'post' ?'<h1 class="fw-medium mb-3" style="font-size:28px;line-height:1.3">' + this.escapeHtml(post.title) + '</h1>': '') +
            contentBody +
            '<div class="d-flex align-items-center gap-2 mb-2"><span class="text-muted" style="font-size:13px">' + publishedDate + (wasEdited ? ' <span class="mx-1">&middot;</span> <i class="bi bi-pencil"></i> edited' : '') + '</span></div>' +
            '<div class="d-flex align-items-center gap-2 py-3 border-top border-bottom mb-4 flex-wrap">' +
            '<div class="d-flex align-items-center gap-2">' +
            '<a href="' + (post.authorId ? '/' + encodeURIComponent(post.authorId) : '#') + '" class="d-flex align-items-center gap-2 text-decoration-none text-dark post-author-link">' +
            '<span class="rounded-circle bg-primary bg-opacity-10 d-flex align-items-center justify-content-center fw-medium text-primary" style="width:38px;height:38px;font-size:13px;flex-shrink:0">' + initials + '</span>' +
            '<span class="fw-medium" style="font-size:14px">' + this.escapeHtml(post.authorName || '') + '</span>' +
            '</a>' +
            '<span class="mx-1">&middot;</span>' +
            '<div class="text-muted small" title="Followers"><span data-target="post.followersCount">' + this._randomFollowers() + '</span> followers</div>' +
            '</div>' +
            '<div class="ms-auto d-flex align-items-center gap-2">' +
            (this._isAdmin() ? (
                (post.status === 'pending' ? '<button type="button" class="btn btn-sm btn-success js-admin-publish" data-id="' + post.id + '"><i class="bi bi-check-lg"></i> Publish</button><button type="button" class="btn btn-sm btn-danger js-admin-reject" data-id="' + post.id + '"><i class="bi bi-x-lg"></i> Reject</button>' : '') +
                (post.status !== 'delete' ? '<button type="button" class="btn btn-sm btn-outline-danger js-admin-delete" data-id="' + post.id + '"><i class="bi bi-trash"></i> Delete</button>' : '')
            ) : '<button type="button" class="btn btn-sm btn-primary" data-action="click->post#subscribe"><i class="bi bi-bell"></i> Subscribe</button>') +
            '</div>' +
            '</div>' +
            '</article>';
        this.postDetailTarget.innerHTML = html;
        window.currentPostId = post.id;
        this._bindAdminActions();
        this._bindPollActions();   // <-- add this

        if (window.hljs) {
            document.querySelectorAll('pre code').forEach(function (b) { hljs.highlightElement(b); });
        }
    }

    async recordView(post) {
        if (!post || !post.slug) return;
        try {
            var response = await fetch('/api/posts/' + post.slug + '/view', { method: 'POST' });
            var result = await response.json();
            if (response.ok && result.data) {
                var viewCountEl = this.element.querySelector('[data-target="post.viewCount"]') || document.getElementById('viewCountValue');
                if (viewCountEl) viewCountEl.textContent = result.data.viewCount;
            }
        } catch (e) { }
    }

    // ─── POLL VOTING ─────────────────────────────────────────────────────

    async loadPollResults(post) {
        if (!post || !post.slug) return;
        try {
            var response = await fetch('/api/posts/' + post.slug + '/poll/results', { credentials: 'include' });
            var result = await response.json();
            if (!response.ok || !result.data) return;

            var data = result.data;
            var totalVotes = data.totalVotes || 0;
            var results = data.results || {};
            var userVote = data.userVote;

            var container = this.element.querySelector('.poll-container');
            if (!container) return;
            container.dataset.pollVoted = userVote !== null ? 'true' : 'false';

            // Update vote count
            var countEl = container.querySelector('.poll-vote-count');
            if (countEl) countEl.textContent = totalVotes + ' vote' + (totalVotes !== 1 ? 's' : '');

            var opts = container.querySelectorAll('.poll-option');
            // If user has voted, show results UI
            if (userVote !== null) {
                opts.forEach(function (optEl) {
                    var idx = parseInt(optEl.dataset.pollOption);
                    var count = results[idx] || 0;
                    var pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;

                    var radio = optEl.querySelector('.poll-option-radio');
                    var label = optEl.querySelector('.poll-option-btn');
                    var pctEl = optEl.querySelector('.poll-option-pct');
                    var bar = optEl.querySelector('.poll-option-bar');
                    var barWrap = optEl.querySelector('.progress');

                    if (idx === userVote) {
                        if (radio) { radio.checked = true; }
                        if (label) { label.classList.add('border-primary', 'bg-primary', 'bg-opacity-10'); }
                    }

                    if (pctEl) {
                        pctEl.style.display = '';
                        pctEl.textContent = pct + '%';
                    }
                    if (bar) bar.style.width = pct + '%';
                    if (barWrap) barWrap.style.display = '';
                });

                // Disable further voting
                opts.forEach(function (optEl) {
                    var radio = optEl.querySelector('.poll-option-radio');
                    if (radio) radio.disabled = true;
                    var label = optEl.querySelector('.poll-option-btn');
                    if (label) label.style.cursor = 'default';
                });
            }
        } catch (e) { }
    }

    async castPollVote(event) {
        console.log("castPollVote triggered");
        var btn = event.currentTarget;
        var optionIndex = parseInt(btn.dataset.index);
        var container = btn.closest('.poll-container');
        console.log("container:", container, optionIndex);
        if (!container) return;
        if (container.dataset.pollVoted === 'true') return;


        var slug = this._currentSlug;
        if (!slug) {
            var postIdMeta = this.element.querySelector('[data-target="post.postId"]');
            slug = postIdMeta ? postIdMeta.getAttribute('content') : null;
            if (!slug) slug = window.location.pathname.split("/").pop();
        }
        if (!slug) return;

        try {
            var response = await fetch('/api/posts/' + slug + '/poll/vote', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ optionIndex: optionIndex }),
                credentials: 'include'
            });
            var result = await response.json();
            if (!response.ok) throw new Error(result.message);

            this._updatePollResultsUI(container, result.data);
            Toast.show({ message: 'Vote recorded', type: 'success' });
        } catch (err) {
            Toast.show({ message: err.message, type: 'error' });
        }
    }

    _updatePollResultsUI(container, data) {
        if (!container || !data) return;
        var totalVotes = data.totalVotes || 0;
        var results = data.results || {};
        var userVote = data.userVote;

        container.dataset.pollVoted = 'true';

        var countEl = container.querySelector('.poll-vote-count');
        if (countEl) countEl.textContent = totalVotes + ' vote' + (totalVotes !== 1 ? 's' : '');

        var opts = container.querySelectorAll('.poll-option');
        opts.forEach(function (optEl) {
            var idx = parseInt(optEl.dataset.pollOption);
            var count = results[idx] || 0;
            var pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;

            var radio = optEl.querySelector('.poll-option-radio');
            var label = optEl.querySelector('.poll-option-btn');
            var pctEl = optEl.querySelector('.poll-option-pct');
            var bar = optEl.querySelector('.poll-option-bar');

            if (idx === userVote) {
                if (radio) { radio.checked = true; }
                if (label) { label.classList.add('border-primary'); }
            }

            if (pctEl) {
                pctEl.style.display = '';
                pctEl.textContent = pct + '%';
            }
            if (bar) bar.style.width = pct + '%';
        });
    }

    // ─── REACTIONS ────────────────────────────────────────────────────────────

    // FIX: use getOrCreateInstance so .hide() always has an instance to call,
    // even on the very first click before Bootstrap initialised the dropdown.
    toggleReaction(event) {
        var btn = event.currentTarget;
        var type = btn.getAttribute('data-type') || btn.dataset.type;

        // Resolve slug
        var slug = this._currentSlug;
        if (!slug) {
            var postIdMeta = this.element.querySelector('[data-target="post.postId"]');
            slug = postIdMeta ? postIdMeta.getAttribute('content') : null;
            if (!slug) slug = window.location.pathname.split("/").pop();
        }
        if (!slug) return;

        // Close the dropdown — getOrCreateInstance guarantees we always get an
        // object back, so .hide() is safe to call immediately.
        var dropdownEl = btn.closest('.dropdown');
        if (dropdownEl && window.bootstrap && bootstrap.Dropdown) {
            var toggleBtn = dropdownEl.querySelector('[data-bs-toggle="dropdown"]');
            if (toggleBtn) {
                var dd = bootstrap.Dropdown.getOrCreateInstance(toggleBtn);
                dd.hide();
            }
        }

        // Optimistic UI update + debounced API call
        this._optimisticReact({ slug: slug }, type);
    }

    loadReactions(post) {
        if (!post || !post.slug) return;
        this._currentSlug = post.slug;
        fetch('/api/posts/' + post.slug + '/reactions', { credentials: 'include' })
            .then(function (response) { return response.json(); })
            .then(function (result) {
                if (result.data) {
                    this.updateReactionUI(result.data.counts, result.data.userReaction);
                    this._currentReaction = result.data.userReaction;
                    this._showUserReaction(result.data.userReaction);

                    var totalEl = this.element.querySelector('[data-target="post.totalReactions"]');
                    if (totalEl) {
                        var total = 0;
                        Object.keys(result.data.counts).forEach(function (k) { total += result.data.counts[k]; });
                        totalEl.textContent = total;
                    }
                }
            }.bind(this))
            .catch(function () { });
    }

    // FIX: never set btn.disabled — disabling blocks the click so the user
    // cannot toggle (un-react) their current reaction.
    _optimisticReact(post, type) {
        var totalEl = this.element.querySelector('[data-target="post.totalReactions"]');
        var currentTotal = totalEl ? parseInt(totalEl.textContent) || 0 : 0;
        var oldType = this._reactionCache ? this._reactionCache.oldType : (this._currentReaction || null);

        // Toggle logic: clicking the active reaction removes it
        var newReaction = (oldType === type) ? null : type;
        var inc = newReaction === null ? -1 : (oldType ? 0 : 1);

        // Update total count
        if (totalEl) totalEl.textContent = Math.max(0, currentTotal + inc);

        // Update trigger icon
        this._showUserReaction(newReaction);
        this._currentReaction = newReaction;

        // Highlight the active button — NO disabled toggling
        this.element.querySelectorAll('[data-target="post.reactionBtn"]').forEach(function (btn) {
            if (newReaction && btn.dataset.type === newReaction) {
                btn.classList.remove('btn-outline-secondary');
                btn.classList.add('btn-primary');
            } else {
                btn.classList.remove('btn-primary');
                btn.classList.add('btn-outline-secondary');
            }
        });

        // Update per-type counts in the dropdown (if count spans exist)
        this.element.querySelectorAll('[data-target="post.reactionCount"]').forEach(function (el) {
            var t = el.dataset.type;
            if (t === type && oldType !== type) {
                el.textContent = parseInt(el.textContent) + 1;
            } else if (t === oldType && oldType !== type) {
                el.textContent = Math.max(0, parseInt(el.textContent) - 1);
            }
        });

        // Debounce: send API call 10s after last optimistic update
        if (this._reactionTimer) clearTimeout(this._reactionTimer);
        this._reactionCache = { type: type, oldType: oldType };

        this._reactionTimer = setTimeout(function () {
            this._sendReaction(post, this._reactionCache.type).then(function () {
                this._reactionCache = null;
            }.bind(this)).catch(function () {
                // Revert UI on error
                this._currentReaction = oldType;
                this._showUserReaction(oldType);
                if (totalEl) totalEl.textContent = Math.max(0, parseInt(totalEl.textContent) - inc);
                Toast.show({ message: 'Reaction failed to save.', type: 'error' });
            }.bind(this));
        }.bind(this), 10000);
    }

    _showUserReaction(type) {
        var triggerEl = this.element.querySelector('[data-target="post.reactionTrigger"]');
        if (!triggerEl) return;
        triggerEl.querySelectorAll('[data-current-reaction-icon]').forEach(function (el) {
            if (!type) {
                el.style.display = el.getAttribute('data-current-reaction-icon') === 'default' ? '' : 'none';
                return;
            }
            el.style.display = el.getAttribute('data-current-reaction-icon') === type ? '' : 'none';
        });
        triggerEl.setAttribute('aria-label', type ? 'Selected reaction: ' + type : 'Choose reaction');
    }

    async _sendReaction(post, type) {
        var response = await fetch('/api/posts/' + post.slug + '/reactions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: type }),
            credentials: 'include'
        });
        var result = await response.json();
        if (response.ok && result.data) {
            // Reconcile with authoritative server counts
            var totalEl = this.element.querySelector('[data-target="post.totalReactions"]');
            if (totalEl) {
                var total = 0;
                Object.keys(result.data.counts).forEach(function (k) { total += result.data.counts[k]; });
                totalEl.textContent = total;
            }
            this.element.querySelectorAll('[data-target="post.reactionCount"]').forEach(function (el) {
                var t = el.dataset.type;
                if (result.data.counts[t] !== undefined) el.textContent = result.data.counts[t];
            });
        }
    }

    // FIX: removed btn.disabled = true/false — use class-only active state
    updateReactionUI(counts, userReaction) {
        this.element.querySelectorAll('[data-target="post.reactionBtn"]').forEach(function (btn) {
            var type = btn.dataset.type;
            var countSpan = btn.querySelector('[data-target="post.reactionCount"]');
            if (countSpan && counts[type] !== undefined) {
                countSpan.textContent = counts[type];
            }
            if (userReaction === type) {
                btn.classList.remove('btn-outline-secondary');
                btn.classList.add('btn-primary');
            } else {
                btn.classList.remove('btn-primary');
                btn.classList.add('btn-outline-secondary');
            }
        });
        this._showUserReaction(userReaction);
    }

    // ─── ADMIN ────────────────────────────────────────────────────────────────

    _isAdmin() {
        var meta = document.querySelector('meta[name="user-role"]');
        return meta && meta.getAttribute('content') === 'admin';
    }

    _bindAdminActions() {
        this.postDetailTarget.querySelectorAll('.js-admin-publish').forEach(function (btn) {
            btn.addEventListener('click', function (e) { this.adminPublish(e); }.bind(this));
        }.bind(this));
        this.postDetailTarget.querySelectorAll('.js-admin-reject').forEach(function (btn) {
            btn.addEventListener('click', function (e) { this.adminReject(e); }.bind(this));
        }.bind(this));
        this.postDetailTarget.querySelectorAll('.js-admin-delete').forEach(function (btn) {
            btn.addEventListener('click', function (e) { this.adminDelete(e); }.bind(this));
        }.bind(this));
    }

    _bindPollActions() {
        var container = this.postDetailTarget.querySelector('.poll-container');
        if (!container) return;
        container.querySelectorAll('.poll-option-radio').forEach(function (radio) {
            radio.addEventListener('click', this.castPollVote.bind(this));
        }.bind(this));
    }

    async adminPublish(event) {
        var id = event.currentTarget.dataset.id;
        if (!id) return;
        if (!window.confirm('Publish this post? The author will be notified.')) return;
        try {
            var response = await fetch('/api/posts/' + id + '/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'publish' }), credentials: 'include' });
            var result = await response.json();
            if (!response.ok) throw new Error(result.message);
            Toast.show({ message: 'Post published. Author has been notified.', type: 'success' });
            this.loadPost();
        } catch (err) { Toast.show({ message: err.message, type: 'error' }); }
    }

    async adminReject(event) {
        var id = event.currentTarget.dataset.id;
        if (!id) return;
        var reason = window.prompt('Reason for rejection:');
        if (!reason || !reason.trim()) return;
        try {
            var response = await fetch('/api/posts/' + id + '/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'reject', rejectReason: reason.trim() }), credentials: 'include' });
            var result = await response.json();
            if (!response.ok) throw new Error(result.message);
            Toast.show({ message: 'Post rejected. Author has been notified.', type: 'success' });
            this.loadPost();
        } catch (err) { Toast.show({ message: err.message, type: 'error' }); }
    }

    async adminDelete(event) {
        var id = event.currentTarget.dataset.id;
        if (!id) return;
        if (!window.confirm('Delete this post? This cannot be undone.')) return;
        try {
            var response = await fetch('/api/posts/' + id, { method: 'DELETE', credentials: 'include' });
            var result = await response.json();
            if (!response.ok) throw new Error(result.message);
            Toast.show({ message: 'Post deleted.', type: 'success' });
            setTimeout(function () { window.location.href = '/posts'; }, 600);
        } catch (err) { Toast.show({ message: err.message, type: 'error' }); }
    }

    // ─── MISC ─────────────────────────────────────────────────────────────────

    _randomFollowers() {
        var seed = String((this._editingPost && this._editingPost.authorId) || (window.currentPostId) || 'anon');
        var h = 0;
        for (var i = 0; i < seed.length; i++) { h = ((h << 5) - h) + seed.charCodeAt(i); h |= 0; }
        return (Math.abs(h) % 4950) + 50;
    }

    subscribe(event) {
        var btn = event && event.currentTarget;
        if (!btn) return;
        var isSubscribed = btn.dataset.subscribed === '1';
        if (isSubscribed) {
            btn.dataset.subscribed = '0';
            btn.classList.remove('btn-success');
            btn.classList.add('btn-primary');
            btn.innerHTML = '<i class="bi bi-bell"></i> Subscribe';
            Toast.show({ message: 'Unsubscribed.', type: 'info' });
        } else {
            btn.dataset.subscribed = '1';
            btn.classList.remove('btn-primary');
            btn.classList.add('btn-success');
            btn.innerHTML = '<i class="bi bi-bell-fill"></i> Subscribed';
            Toast.show({ message: 'Subscribed!', type: 'success' });
        }
    }

    renderComments(comments) {
        if (!comments.length) {
            this.commentsListTarget.innerHTML = '<p class="text-muted text-center py-3" style="font-size:14px">No comments yet. Be the first to comment!</p>';
            return;
        }
        var html = comments.map(function (comment) {
            var initials = (comment.authorName || 'U').split(' ').slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
            return '<div class="card border mb-3"><div class="card-body py-2 px-3">' +
                '<div class="d-flex align-items-center justify-content-between mb-2">' +
                '<div class="d-flex align-items-center gap-2">' +
                '<div class="rounded-circle bg-success bg-opacity-10 d-flex align-items-center justify-content-center text-success fw-medium" style="width:28px;height:28px;font-size:11px;flex-shrink:0">' + initials + '</div>' +
                '<span class="fw-medium" style="font-size:13px">' + this.escapeHtml(comment.authorName) + '</span>' +
                '</div>' +
                '<small class="text-muted">' + new Date(comment.createdAt).toLocaleString() + '</small>' +
                '</div>' +
                '<p class="mb-0 text-secondary" style="font-size:14px">' + this.escapeHtml(comment.content) + '</p>' +
                '</div></div>';
        }.bind(this)).join('');
        this.commentsListTarget.innerHTML = html;
    }

    async loadComments(postId) {
        try {
            var response = await fetch('/api/comments/post/' + postId + '?limit=50', { credentials: "include" });
            var result = await response.json();
            if (!response.ok) throw new Error(result.message);
            this.hideSkeleton(this.commentsListTarget);
            this.renderComments(result.data.comments);
        } catch (err) {
            this.hideSkeleton(this.commentsListTarget);
            this.commentsListTarget.innerHTML = '<div class="alert alert-warning">Could not load comments: ' + err.message + '</div>';
        }
    }

    setupCommentForm() {
        var form = this.commentFormTarget || this.element.querySelector('[data-target="post.commentForm"]');
        if (!form) return;
        var submitBtn = form.querySelector('button');
        var handleSubmit = async function (e) {
            e.preventDefault();
            e.stopPropagation();
            var postId = window.currentPostId;
            var textarea = form.querySelector("textarea[name='content']");
            var content = textarea?.value?.trim();
            if (!content) { Toast.show({ message: "Comment cannot be empty.", type: "warning" }); return; }
            if (!postId) { Toast.show({ message: "Could not identify post.", type: "error" }); return; }
            try {
                if (submitBtn) submitBtn.disabled = true;
                var response = await fetch("/api/comments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId: postId, content: content }), credentials: "include" });
                var result = await response.json();
                if (!response.ok) throw new Error(result.message);
                Toast.show({ message: "Comment added!", type: "success" });
                form.reset();
                this.loadComments(postId);
            } catch (err) { Toast.show({ message: err.message, type: "error" }); } finally { if (submitBtn) submitBtn.disabled = false; }
        }.bind(this);
        form.addEventListener("submit", handleSubmit);
        if (submitBtn) submitBtn.addEventListener("click", handleSubmit);
    }

    escapeHtml(str) {
        if (!str) return "";
        return String(str).replace(/[&<>"]/g, function (m) {
            if (m === "&") return "\x26\x61\x6d\x70\x3b";
            if (m === "<") return "\x26\x6c\x74\x3b";
            if (m === ">") return "\x26\x67\x74\x3b";
            if (m === '"') return "\x26\x71\x75\x6f\x74\x3b";
            return m;
        });
    }

    stripHtml(html) {
        if (!html) return "";
        var tmp = document.createElement("div");
        tmp.innerHTML = html;
        return tmp.textContent || tmp.innerText || "";
    }

    truncate(text, maxLen) {
        if (!text) return "";
        if (text.length <= maxLen) return text;
        return text.substr(0, maxLen).trim() + "\u2026";
    }

    // ─── SHARE ─────────────────────────────────────────────────────

    /**
     * Share the current post on a social platform.
     * Called via: data-action="click->post#shareOnPlatform"
     * The triggering element must have data-platform="whatsapp|facebook|twitter|copy"
     */
    shareOnPlatform(event) {
        event.preventDefault();
        const btn = event.currentTarget;
        const platform = btn.dataset.platform || btn.getAttribute('data-platform');
        if (!platform) return;

        const url = encodeURIComponent(window.location.href);
        const title = encodeURIComponent(document.title || 'Check this out');
        let shareUrl = '';

        switch (platform) {
            case 'whatsapp':
                shareUrl = 'https://wa.me/?text=' + title + '%20' + url;
                break;
            case 'facebook':
                shareUrl = 'https://www.facebook.com/sharer/sharer.php?u=' + url;
                break;
            case 'twitter':
                shareUrl = 'https://twitter.com/intent/tweet?text=' + title + '&url=' + url;
                break;
            case 'copy':
                navigator.clipboard.writeText(window.location.href).then(() => {
                    if (typeof Toast !== 'undefined' && Toast.show) {
                        Toast.show({ message: 'Link copied to clipboard!', type: 'success' });
                    } else {
                        alert('Link copied to clipboard!');
                    }
                });
                return;
        }

        if (shareUrl) {
            window.open(shareUrl, '_blank', 'width=600,height=400');
        }
    }

    /**
     * Scroll smoothly to the comments section.
     * Called via: data-action="click->post#scrollToComments"
     */
    scrollToComments(event) {
        event.preventDefault();
        const commentsSection = this.commentsSectionTarget
            || this.element.querySelector('[data-target="post.commentsSection"]');
        if (commentsSection) {
            commentsSection.scrollIntoView({ behavior: 'smooth' });
        }
    }
}
