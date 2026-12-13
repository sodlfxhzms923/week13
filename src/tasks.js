const { randomUUID } = require('node:crypto');

class TaskPlanner {
    constructor() {
        this.tasks = [];
    }

    validatePriority(priority) {
        if (!['low', 'normal', 'high'].includes(priority)) {
            throw new Error('Invalid priority');
        }
    }

    addTask(title, priority = 'normal') {
        if (typeof title !== 'string' ||
            !title.trim() || title.length > 200) {
            throw new Error('Invalid task title');
        }

        this.validatePriority(priority);

        const task = {
            id: randomUUID(),
            title: title.trim(),
            priority,
            completed: false,
            createdAt: new Date().toISOString()
        };

        this.tasks.push(task);

        return task;
    }

    findTask(id) {
        const task = this.tasks.find(
            task => task.id === id
        );

        if (!task) {
            throw new Error('Task not found');
        }

        return task;
    }

    toggleTask(id) {
        const task = this.findTask(id);

        task.completed = !task.completed;

        return task;
    }

    updatePriority(id, priority) {
        this.validatePriority(priority);

        const task = this.findTask(id);

        task.priority = priority;

        return task;
    }

    removeTask(id) {
        const index = this.tasks.findIndex(
            task => task.id === id
        );

        if (index === -1) {
            throw new Error('Task not found');
        }

        this.tasks.splice(index, 1);
    }

    getTasks() {
        return this.tasks.map(task => ({ ...task }));
    }

    getStatistics() {
        const total = this.tasks.length;

        const completed = this.tasks.filter(
            task => task.completed
        ).length;

        return {
            total,
            completed,
            pending: total - completed,
            completionRate: total === 0
                ? 0
                : Number(
                    (completed / total * 100).toFixed(2)
                )
        };
    }
}

module.exports = TaskPlanner;
