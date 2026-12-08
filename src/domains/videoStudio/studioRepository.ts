export const videoStudioRepository = {
  projects: {
    async list() { return { data: [] }; },
    async getById() { return { data: null }; },
    async create() { return { data: null }; },
    async update() { return { data: null }; },
    async delete() { return { data: true }; },
  }
};
