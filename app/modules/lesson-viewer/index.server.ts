/**
 * The lesson viewer's course, curriculum and progress data.
 * Comments are in `thread.server.ts`, quizzes in `quiz.server.ts`.
 */
export {
  calculateWatchProgress,
  flattenCourseLessons,
  getCourseWithDetails,
  getLastWatchPosition,
  getLessonById,
  getLessonProgress,
  getLessonProgressForCourse,
  getModuleById,
  getUserById,
  markLessonComplete,
  markLessonInProgress,
} from "./lib/course.server";
